import { Inject, Injectable, BadRequestException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@common/prisma/prisma.service';
import { LivenessService } from './liveness.service';
import { FaceFrame, FacePurpose, FaceProvider } from './face/face-provider';
import { FACE_PROVIDER_TOKEN, createFaceProvider } from './face/face-provider.factory';

const MAX_FRAMES = 30;
const MAX_FRAME_CHARS = 2_000_000; // ~1.5 MB base64 per frame (batas kasar)

/**
 * Pipeline wajah SERVER-SIDE (P0 batch 2 — effort besar).
 *
 * Alur:
 *   1. `startSession` → buat FaceLivenessSession PENDING + kembalikan tantangan
 *      (jumlah frame minimum).
 *   2. `completeSession` → klien unggah rangkaian frame; SERVER menjalankan
 *      provider liveness + ekstraksi embedding. Bila LIVE, server menerbitkan
 *      token server-verified (via LivenessService.issueServerToken) dan
 *      menyimpannya sebagai `issuedToken`. Bukan LIVE → status FAILED.
 *
 * Token inilah yang kemudian dipakai enroll/verify/clock. Karena liveness &
 * embedding dinilai/dihitung SERVER (bukan klaim klien), tiga gap tertutup:
 *   - enroll tanpa liveness (server wajib LIVE),
 *   - embedding palsu (embedding dari provider server),
 *   - token replay (token server single-use persisten).
 */
@Injectable()
export class FacePipelineService {
  private readonly provider: FaceProvider;
  private readonly minFrames: number;
  private readonly sessionTtlMs: number;
  private readonly requireServerEmbedding: boolean;
  private readonly defaultMinLivenessScore: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly liveness: LivenessService,
    @Inject(FACE_PROVIDER_TOKEN) provider: FaceProvider,
  ) {
    this.provider = provider ?? createFaceProvider(config);
    this.minFrames = Number(config.get('FACE_LIVENESS_MIN_FRAMES', 3));
    this.sessionTtlMs = Number(config.get('FACE_LIVENESS_SESSION_TTL_MS', 120_000));
    // Bila true & provider tak mengembalikan embedding → sesi gagal (server tak
    // mau menerima embedding klien sama sekali). Default false (fallback klien).
    this.requireServerEmbedding =
      String(config.get('FACE_LIVENESS_REQUIRE_SERVER_EMBEDDING', 'false')).toLowerCase() === 'true';
    // Skor liveness minimum (0-1) untuk sesi dianggap LIVEN (bisa di-override
    // per-tenant via anti-spoof settings `minLivenessScore`).
    this.defaultMinLivenessScore = Number(config.get('MIN_LIVENESS_SCORE', 0.6));
  }

  /** Apakah pipeline server-side aktif (FACE_PROVIDER != off, default local aktif). */
  get enabled(): boolean {
    return String(this.config.get('FACE_PROVIDER', 'local')).toLowerCase() !== 'off';
  }

  get providerName(): string {
    return this.provider.name;
  }

  async startSession(tenantId: string, employeeId: string, purpose: FacePurpose) {
    if (!this.enabled) {
      throw new BadRequestException('Pipeline wajah server-side tidak aktif (FACE_PROVIDER=off)');
    }
    const expiresAt = new Date(Date.now() + this.sessionTtlMs);
    const session = await this.prisma.faceLivenessSession.create({
      data: { tenantId, employeeId, provider: this.provider.name, purpose, status: 'PENDING', expiresAt },
      select: { id: true, expiresAt: true },
    });
    return {
      sessionId: session.id,
      minFrames: this.minFrames,
      maxFrames: MAX_FRAMES,
      provider: this.provider.name,
      expiresAt: session.expiresAt,
    };
  }

  async completeSession(
    tenantId: string,
    employeeId: string,
    sessionId: string,
    frames: FaceFrame[],
  ) {
    if (!this.enabled) {
      throw new BadRequestException('Pipeline wajah server-side tidak aktif (FACE_PROVIDER=off)');
    }
    const session = await this.prisma.faceLivenessSession.findFirst({
      where: { id: sessionId, tenantId, employeeId },
    });
    if (!session) throw new BadRequestException('Sesi liveness tidak ditemukan');
    if (session.status !== 'PENDING') {
      throw new BadRequestException('Sesi liveness sudah diproses');
    }
    if (session.expiresAt.getTime() <= Date.now()) {
      await this.prisma.faceLivenessSession.update({
        where: { id: sessionId },
        data: { status: 'FAILED', failureReason: 'Sesi kedaluwarsa' },
      });
      throw new BadRequestException('Sesi liveness kedaluwarsa — mulai sesi baru');
    }
    this.assertFrames(frames);

    const assessment = await this.provider.assess({
      tenantId,
      employeeId,
      purpose: session.purpose as FacePurpose,
      frames,
    });

    const serverEmbeddingJson =
      assessment.embedding && assessment.embedding.length
        ? JSON.stringify(assessment.embedding)
        : null;

    // Resolve min liveness score per-tenant (from anti-spoof settings) or use
    // env-level default. A session below this score is treated as NOT LIVE even
    // if the provider says live — additional anti-spoof hardening.
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const minLivenessScore =
      (tenant?.settings as Record<string, any>)?.antiSpoof?.minLivenessScore ??
      this.defaultMinLivenessScore;

    const live =
      assessment.live &&
      assessment.score >= minLivenessScore &&
      (!this.requireServerEmbedding || Boolean(serverEmbeddingJson));

    if (!live) {
      await this.prisma.faceLivenessSession.update({
        where: { id: sessionId },
        data: {
          status: 'FAILED',
          live: false,
          liveScore: assessment.score,
          frameCount: frames.length,
          failureReason:
            assessment.reason ??
            (this.requireServerEmbedding ? 'Provider tak mengembalikan embedding' : 'Bukan wajah hidup'),
          verifiedAt: new Date(),
        },
      });
      return {
        sessionId,
        live: false,
        score: assessment.score,
        reason: assessment.reason ?? 'Verifikasi liveness gagal',
      };
    }

    // LIVE → terbitkan token server-verified single-use (divalidasi assertToken).
    const { token, expiresAt } = this.liveness.issueServerToken(tenantId, employeeId);
    await this.prisma.faceLivenessSession.update({
      where: { id: sessionId },
      data: {
        status: 'VERIFIED',
        live: true,
        liveScore: assessment.score,
        embedding: serverEmbeddingJson,
        frameCount: frames.length,
        issuedToken: token,
        verifiedAt: new Date(),
        expiresAt,
      },
    });

    return {
      sessionId,
      live: true,
      score: assessment.score,
      livenessToken: token,
      expiresAt,
      // true bila server menghasilkan embedding (klien tak perlu kirim vektor).
      serverEmbedding: Boolean(serverEmbeddingJson),
    };
  }

  private assertFrames(frames: FaceFrame[]): void {
    if (!Array.isArray(frames) || frames.length === 0) {
      throw new BadRequestException('Frame wajah wajib diunggah');
    }
    if (frames.length < this.minFrames) {
      throw new BadRequestException(`Butuh minimal ${this.minFrames} frame`);
    }
    if (frames.length > MAX_FRAMES) {
      throw new BadRequestException(`Maksimal ${MAX_FRAMES} frame`);
    }
    for (const f of frames) {
      if (!f || typeof f.data !== 'string' || f.data.length === 0) {
        throw new BadRequestException('Setiap frame harus memuat data base64');
      }
      if (f.data.length > MAX_FRAME_CHARS) {
        throw new BadRequestException('Frame terlalu besar');
      }
    }
  }

  /**
   * P0 batch 2 — retention: buang sesi wajah yang sudah kedaluwarsa (PENDING yang
   * tak pernah diselesaikan maupun VERIFIED/FAILED lama) agar tabel tidak tumbuh
   * tanpa batas. Aman: sesi kedaluwarsa sudah ditolak `completeSession` dan tak
   * lagi dirujuk `assertVerifiedSession`. Dijadwalkan harian 04:30.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM, { name: 'face-session-gc' })
  async pruneExpiredSessions(): Promise<number> {
    const { count } = await this.prisma.faceLivenessSession.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
    return count;
  }

  /**
   * Daftar sesi verifikasi wajah (FaceLivenessSession) untuk review HR.
   * Mengembalikan sesi terbaru dengan status, skor liveness, dan alasan gagal
   * sehingga HR dapat memantau proses verifikasi dan potensi anomali (paritas
   * Talenta Liveness Validation: "proses verifikasi ... melalui dashboard").
   */
  async listSessions(
    tenantId: string,
    opts?: {
      employeeId?: string;
      status?: string;
      limit?: number;
      cursor?: string;
    },
  ) {
    const limit = Math.min(opts?.limit ?? 50, 100);
    const sessions = await this.prisma.faceLivenessSession.findMany({
      where: {
        tenantId,
        ...(opts?.employeeId ? { employeeId: opts.employeeId } : {}),
        ...(opts?.status ? { status: opts.status } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit + 1, // +1 untuk deteksi ada halaman berikutnya
      ...(opts?.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        employeeId: true,
        provider: true,
        purpose: true,
        status: true,
        live: true,
        liveScore: true,
        frameCount: true,
        failureReason: true,
        createdAt: true,
        verifiedAt: true,
        expiresAt: true,
      },
    });
    const hasMore = sessions.length > limit;
    const data = hasMore ? sessions.slice(0, limit) : sessions;
    const nextCursor = data.length > 0 ? data[data.length - 1].id : null;
    // Sertakan nama karyawan agar dashboard HR langsung terbaca (tanpa join
    // Prisma — FaceLivenessSession hanya menyimpan employeeId string).
    const ids = [...new Set(data.map((s) => s.employeeId))];
    const employees =
      ids.length > 0
        ? await this.prisma.employee.findMany({
            where: { tenantId, id: { in: ids } },
            select: { id: true, fullName: true, employeeId: true },
          })
        : [];
    const byId = new Map(employees.map((e) => [e.id, e]));
    return {
      data: data.map((s) => ({ ...s, employee: byId.get(s.employeeId) ?? null })),
      nextCursor,
      hasMore,
    };
  }
}
