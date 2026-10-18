import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHmac, randomBytes, timingSafeEqual, createHash } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';

export type LivenessAction = 'BLINK' | 'TURN_HEAD';

export interface LivenessEvent {
  action: LivenessAction;
  /** Epoch ms — kapan klien mendeteksi gerakan selesai. */
  at: number;
}

interface LivenessChallenge {
  id: string;
  tenantId: string;
  employeeId: string;
  actions: LivenessAction[];
  issuedAt: number;
  expiresAt: number;
  used: boolean;
}

/**
 * Liveness challenge (gap parity "Liveness Detection" Talenta):
 * 1. Klien minta challenge → server pilih urutan gerakan acak (BLINK/TURN_HEAD).
 * 2. Klien menyelesaikan gerakan, kirim events dengan timestamp.
 * 3. Server validasi urutan + jendela waktu → terbitkan token HMAC sekali pakai.
 * 4. Token dilampirkan saat verify wajah / clock-in FACE (anti photo-spoof).
 *
 * Tantangan disimpan in-memory (konsisten dengan replay-nonce di
 * BiometricService); token divalidasi via HMAC sehingga aman lintas proses
 * selama secret sama.
 */
@Injectable()
export class LivenessService {
  private readonly challenges = new Map<string, LivenessChallenge>();
  /** Token liveness yang sudah dipakai (key `tenantId|employeeId|token`) → expiry. */
  private readonly usedTokens = new Map<string, number>();
  private readonly secret: string;
  private readonly requireToken: boolean;
  private readonly challengeTtlMs: number;
  private readonly tokenTtlMs: number;
  private readonly minEventGapMs: number;
  // P0 batch 2: mode 'server' mewajibkan token berasal dari sesi pipeline
  // server-side (bukan klaim gerakan klien) — menutup "enroll tanpa liveness".
  private readonly serverMode: boolean;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.secret =
      this.config.get<string>('LIVENESS_SECRET') ||
      this.config.get<string>('BIOMETRIC_DEVICE_SECRET') ||
      randomBytes(32).toString('hex'); // fallback: valid dalam satu proses
    this.requireToken =
      String(this.config.get('LIVENESS_REQUIRE_TOKEN', 'true')).toLowerCase() !== 'false';
    this.challengeTtlMs = Number(this.config.get('LIVENESS_CHALLENGE_TTL_MS', 60_000));
    this.tokenTtlMs = Number(this.config.get('LIVENESS_TOKEN_TTL_MS', 120_000));
    this.minEventGapMs = Number(this.config.get('LIVENESS_MIN_EVENT_GAP_MS', 300));
    this.serverMode =
      String(this.config.get('LIVENESS_MODE', 'client')).toLowerCase() === 'server';
  }

  get isRequired(): boolean {
    return this.requireToken;
  }

  /** True bila pipeline wajah server-side diwajibkan (LIVENESS_MODE=server). */
  get isServerMode(): boolean {
    return this.serverMode;
  }

  /** Terbitkan challenge dengan urutan gerakan acak (2 gerakan). */
  createChallenge(tenantId: string, employeeId: string) {
    this.gc();
    const actions: LivenessAction[] = (['BLINK', 'TURN_HEAD'] as LivenessAction[])
      .slice()
      .sort(() => Math.random() - 0.5);
    const now = Date.now();
    const id = randomBytes(16).toString('hex');
    this.challenges.set(id, {
      id,
      tenantId,
      employeeId,
      actions,
      issuedAt: now,
      expiresAt: now + this.challengeTtlMs,
      used: false,
    });
    return {
      challengeId: id,
      actions,
      expiresAt: new Date(now + this.challengeTtlMs).toISOString(),
    };
  }

  /**
   * Validasi urutan gerakan + timing, tandai challenge terpakai, terbitkan
   * token HMAC yang berlaku `tokenTtlMs`.
   */
  verifyChallenge(
    tenantId: string,
    employeeId: string,
    challengeId: string,
    events: LivenessEvent[],
  ) {
    this.gc();
    const challenge = this.challenges.get(challengeId);
    if (!challenge || challenge.tenantId !== tenantId || challenge.employeeId !== employeeId) {
      throw new BadRequestException('Liveness challenge tidak dikenal');
    }
    if (challenge.used) {
      throw new BadRequestException('Liveness challenge sudah dipakai');
    }
    if (Date.now() > challenge.expiresAt) {
      this.challenges.delete(challengeId);
      throw new BadRequestException('Liveness challenge kedaluwarsa — minta challenge baru');
    }
    if (!Array.isArray(events) || events.length !== challenge.actions.length) {
      throw new BadRequestException(
        `Harus menyelesaikan ${challenge.actions.length} gerakan (${challenge.actions.join(', ')})`,
      );
    }

    let prevAt = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.action !== challenge.actions[i]) {
        throw new BadRequestException(`Gerakan ke-${i + 1} harus ${challenge.actions[i]}`);
      }
      if (typeof ev.at !== 'number' || !Number.isFinite(ev.at)) {
        throw new BadRequestException('Timestamp gerakan tidak valid');
      }
      // Toleransi skew jam klien ±5 detik terhadap jendela challenge.
      if (ev.at < challenge.issuedAt - 5_000 || ev.at > Date.now() + 5_000) {
        throw new BadRequestException('Timestamp gerakan di luar jendela challenge');
      }
      if (i > 0 && ev.at - prevAt < this.minEventGapMs) {
        throw new BadRequestException('Gerakan terlalu cepat — selesaikan gerakan secara alami');
      }
      prevAt = ev.at;
    }

    challenge.used = true;
    // Token 3-bagian `exp.nonce.sig` — nonce acak mencegah dua challenge yang
    // terverifikasi di milidetik yang sama menghasilkan token identik.
    const nonce = randomBytes(8).toString('hex');
    const exp = Date.now() + this.tokenTtlMs;
    const payload = `${tenantId}|${employeeId}|${exp}|${nonce}`;
    return {
      token: `${exp}.${nonce}.${this.sign(payload)}`,
      expiresAt: new Date(exp).toISOString(),
      actions: challenge.actions,
    };
  }

  /**
   * Wajibkan token liveness (jika `LIVENESS_REQUIRE_TOKEN` aktif) sebelum
   * verifikasi wajah / clock-in FACE.
   *
   * P0 batch 2 — dua lapis:
   *  1. SINGLE-USE PERSISTEN: token dicatat di tabel `LivenessTokenUse`
   *     (tokenHash UNIK). Pemakaian kedua — di instance MANA pun, bahkan
   *     setelah restart — ditolak (menutup token replay lintas instance).
   *  2. SERVER-MODE: bila `LIVENESS_MODE=server`, token HARUS berasal dari
   *     sesi pipeline server-side yang terverifikasi (FaceLivenessSession
   *     live). Token dari klaim gerakan klien ditolak — menutup
   *     "enroll/clock tanpa liveness nyata".
   */
  async assertToken(
    tenantId: string,
    employeeId: string,
    token?: string,
    opts?: { purpose?: string; sessionId?: string },
  ): Promise<void> {
    if (!this.requireToken) return;
    if (!token) {
      throw new ForbiddenException(
        'Liveness challenge wajib — selesaikan gerakan wajah sebelum verifikasi',
      );
    }
    const { exp } = this.validateTokenShape(tenantId, employeeId, token);

    if (this.serverMode) {
      await this.assertVerifiedSession(tenantId, employeeId, token);
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');
    // Fast-path in-proses (defense-in-depth) lalu otoritatif di DB.
    const key = `${tenantId}|${employeeId}|${token}`;
    if (this.usedTokens.has(key)) {
      throw new ForbiddenException('Liveness token sudah dipakai — ulangi challenge liveness');
    }
    try {
      await this.prisma.livenessTokenUse.create({
        data: {
          tokenHash,
          tenantId,
          employeeId,
          purpose: opts?.purpose ?? 'VERIFY',
          sessionId: opts?.sessionId ?? null,
          expiresAt: new Date(exp),
        },
      });
    } catch (err) {
      // P2002 = unique violation → token sudah dipakai (replay lintas instance).
      if ((err as any)?.code === 'P2002') {
        throw new ForbiddenException('Liveness token sudah dipakai — ulangi challenge liveness');
      }
      throw err;
    }
    this.usedTokens.set(key, exp);
  }

  /**
   * Terbitkan token HMAC server-verified (format sama `exp.nonce.sig`) untuk
   * disimpan sebagai `FaceLivenessSession.issuedToken`. Dipakai FacePipelineService
   * setelah provider menilai wajah LIVE — token inilah yang kemudian divalidasi
   * `assertToken` pada enroll/verify/clock.
   */
  issueServerToken(
    tenantId: string,
    employeeId: string,
    ttlMs: number = this.tokenTtlMs,
  ): { token: string; expiresAt: Date } {
    const nonce = randomBytes(8).toString('hex');
    const exp = Date.now() + ttlMs;
    const payload = `${tenantId}|${employeeId}|${exp}|${nonce}`;
    return { token: `${exp}.${nonce}.${this.sign(payload)}`, expiresAt: new Date(exp) };
  }

  /** Validasi format + expiry + tanda tangan HMAC token. Throw bila tidak valid. */
  private validateTokenShape(
    tenantId: string,
    employeeId: string,
    token: string,
  ): { exp: number; nonce: string } {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Liveness token tidak valid');
    }
    const [expStr, nonce, sig] = parts;
    const exp = Number(expStr);
    if (!expStr || !nonce || !sig || !Number.isFinite(exp)) {
      throw new UnauthorizedException('Liveness token tidak valid');
    }
    if (Date.now() > exp) {
      throw new UnauthorizedException('Liveness token kedaluwarsa — ulangi challenge');
    }
    const expected = this.sign(`${tenantId}|${employeeId}|${exp}|${nonce}`);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Liveness token tidak valid');
    }
    return { exp, nonce };
  }

  /**
   * Server-mode: token harus merujuk sesi pipeline yang TERVERIFIKASI & LIVE.
   * Menolak token dari challenge gerakan klien (tak punya sesi server).
   */
  private async assertVerifiedSession(
    tenantId: string,
    employeeId: string,
    token: string,
  ): Promise<void> {
    const session = await this.prisma.faceLivenessSession.findFirst({
      where: {
        tenantId,
        employeeId,
        issuedToken: token,
        status: 'VERIFIED',
        live: true,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!session) {
      throw new UnauthorizedException(
        'Token liveness tidak berasal dari sesi verifikasi server yang valid — gunakan pipeline wajah server-side',
      );
    }
  }

  /**
   * P0 batch 2 — retention: buang baris `LivenessTokenUse` yang sudah kedaluwarsa
   * agar tabel registry single-use tidak tumbuh tanpa batas. Aman karena token
   * kedaluwarsa sudah pasti ditolak `assertToken`. Dijadwalkan harian 04:15.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'liveness-token-gc' })
  async pruneExpiredTokenUses(): Promise<number> {
    const { count } = await this.prisma.livenessTokenUse.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return count;
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  private gc(): void {
    const now = Date.now();
    for (const [key, challenge] of this.challenges) {
      if (challenge.expiresAt <= now) this.challenges.delete(key);
    }
    for (const [key, expiresAt] of this.usedTokens) {
      if (expiresAt <= now) this.usedTokens.delete(key);
    }
  }
}

