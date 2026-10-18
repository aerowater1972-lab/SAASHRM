import { Injectable, BadRequestException, UnauthorizedException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, createHash, timingSafeEqual, randomBytes } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { ClockInMethod } from '../dto/clock-in.dto';
import { BiometricType, DeviceClockInDto } from '../dto/biometric.dto';
import { LivenessService } from './liveness.service';
import {
  DevicePushRequest,
  DevicePushResponse,
  SUPPORTED_DEVICE_VENDORS,
} from './device-adapters/device-adapter';
import { getDeviceAdapter } from './device-adapters/registry';

export interface DeviceLogItem {
  deviceId?: string;
  employeeId?: string;
  devicePin?: string;
  ts: number;
  direction: 'in' | 'out';
  photo?: string;
}

@Injectable()
export class BiometricService {
  private readonly faceMatchThreshold: number;
  private readonly deviceSecret: string;
  // Validasi embedding ketat (anti-enroll sampah/palsu).
  private readonly embeddingDim: number;
  private readonly embeddingNormTolerance: number;
  // Admin enroll wajah juga wajib liveness (default true) — cegah HR
  // mendaftarkan foto statis milik orang lain.
  private readonly adminEnrollRequireLiveness: boolean;
  // Replay protection: remember recently seen (deviceId|ts) nonces for a short TTL.
  private readonly usedNonces = new Map<string, number>();
  private readonly nonceTtlMs: number;
  private readonly maxClockSkewMs: number;
  // Push vendor (ADMS/ISAPI): wajib comm key di setiap request (default false —
  // firmware ADMS tidak selalu mengulang comm key pada POST data).
  private readonly requireVendorCommKey: boolean;
  // Opsional: scan masuk kedua ≥ N menit setelah clockIn dianggap clock-out
  // otomatis (0 = nonaktif; untuk mesin Hikvision tanpa arah in/out).
  private readonly autoClockOutAfterMin: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly livenessService: LivenessService,
  ) {
    this.faceMatchThreshold = this.config.get<number>('FACE_MATCH_THRESHOLD', 0.85);
    this.deviceSecret = this.config.get<string>('BIOMETRIC_DEVICE_SECRET', '');
    this.nonceTtlMs = this.config.get<number>('BIOMETRIC_NONCE_TTL_MS', 5 * 60 * 1000);
    this.maxClockSkewMs = this.config.get<number>('BIOMETRIC_CLOCK_SKEW_MS', 5 * 60 * 1000);
    this.embeddingDim = Number(this.config.get('FACE_EMBEDDING_DIM', 128));
    this.embeddingNormTolerance = Number(this.config.get('FACE_EMBEDDING_NORM_TOLERANCE', 0.05));
    this.adminEnrollRequireLiveness =
      String(this.config.get('ENROLL_REQUIRE_LIVENESS_ADMIN', 'true')).toLowerCase() !== 'false';
    this.requireVendorCommKey =
      String(this.config.get('BIOMETRIC_REQUIRE_COMMKEY', 'false')).toLowerCase() === 'true';
    this.autoClockOutAfterMin = Number(this.config.get('BIOMETRIC_AUTO_CLOCKOUT_AFTER_MIN', 0));
  }

  private isReplay(deviceId: string, ts: number): boolean {
    if (Math.abs(Date.now() - ts) > this.maxClockSkewMs) return true;
    return this.isDuplicateNonce(deviceId, ts);
  }

  /** Cek nonce terpakai (anti duplikat) tanpa membatasi umur timestamp. */
  private isDuplicateNonce(deviceId: string, ts: number): boolean {
    const now = Date.now();
    // Drop expired entries opportunistically.
    for (const [key, expiresAt] of this.usedNonces) {
      if (expiresAt <= now) this.usedNonces.delete(key);
    }
    const key = `${deviceId}|${ts}`;
    if (this.usedNonces.has(key)) return true;
    this.usedNonces.set(key, now + this.nonceTtlMs);
    return false;
  }

  async enroll(
    tenantId: string,
    employeeId: string,
    type: BiometricType,
    reference: string,
    deviceId?: string,
    livenessToken?: string,
    actorEmployeeId?: string,
  ) {
    let serverEmbedding: string | null = null;
    if (type === BiometricType.FACE) {
      // Validasi bentuk embedding klien lebih dulu (menolak dimensi/finite/norm
      // salah sebelum menyentuh liveness) — menjaga urutan pemeriksaan lama.
      this.assertValidEmbedding(reference);
      // Liveness WAJIB saat enrollment (self maupun admin) — cegah mendaftarkan
      // foto statis/rekaman milik orang lain. Token diikat ke sesi orang yang
      // mengambil wajah: employeeId (self-enroll) atau actorEmployeeId
      // (admin enroll; akun non-employee seperti sysadmin dilewati).
      const isSelf = !actorEmployeeId || actorEmployeeId === employeeId;
      if ((isSelf || this.adminEnrollRequireLiveness) && (isSelf || actorEmployeeId)) {
        await this.livenessService.assertToken(
          tenantId,
          actorEmployeeId ?? employeeId,
          livenessToken,
        );
      }
      // P0 batch 2 — tutup "embedding palsu": bila token merujuk sesi pipeline
      // server-side yang mengekstrak embedding SENDIRI, pakai embedding server
      // (abaikan embedding klien). Server tak lagi mempercayai vektor klien.
      serverEmbedding = await this.resolveServerEmbedding(tenantId, employeeId, livenessToken);
      const effectiveReference = serverEmbedding ?? reference;
      // Validasi ulang embedding efektif (server juga tervalidasi ketat).
      this.assertValidEmbedding(effectiveReference);
      return this.prisma.biometricCredential.upsert({
        where: { tenantId_employeeId_type: { tenantId, employeeId, type } },
        create: { tenantId, employeeId, type, reference: effectiveReference, deviceId, isActive: true },
        update: { reference: effectiveReference, deviceId, isActive: true, updatedAt: new Date() },
      });
    }

    return this.prisma.biometricCredential.upsert({
      where: { tenantId_employeeId_type: { tenantId, employeeId, type } },
      create: { tenantId, employeeId, type, reference, deviceId, isActive: true },
      update: { reference, deviceId, isActive: true, updatedAt: new Date() },
    });
  }

  /**
   * P0 batch 2: ambil embedding hasil ekstraksi SERVER dari sesi pipeline
   * (FaceLivenessSession.embedding) bila token liveness merujuk sesi terverifikasi.
   * Mengembalikan string JSON array bila ada, atau null (→ pakai embedding klien).
   */
  private async resolveServerEmbedding(
    tenantId: string,
    employeeId: string,
    livenessToken?: string,
  ): Promise<string | null> {
    if (!livenessToken) return null;
    const session = await this.prisma.faceLivenessSession.findFirst({
      where: {
        tenantId,
        employeeId,
        issuedToken: livenessToken,
        status: 'VERIFIED',
        live: true,
        embedding: { not: null },
        expiresAt: { gt: new Date() },
      },
      select: { embedding: true },
    });
    return session?.embedding ?? null;
  }

  async listForEmployee(tenantId: string, employeeId: string) {
    return this.prisma.biometricCredential.findMany({
      where: { tenantId, employeeId },
      orderBy: { enrolledAt: 'desc' },
    });
  }

  private async findCredentialOrThrow(tenantId: string, id: string) {
    const credential = await this.prisma.biometricCredential.findFirst({
      where: { id, tenantId },
    });
    if (!credential) {
      throw new BadRequestException('Biometric credential not found');
    }
    return credential;
  }

  async setActive(tenantId: string, id: string, isActive: boolean) {
    await this.findCredentialOrThrow(tenantId, id);
    return this.prisma.biometricCredential.update({
      where: { id },
      data: { isActive, updatedAt: new Date() },
    });
  }

  async remove(tenantId: string, id: string) {
    await this.findCredentialOrThrow(tenantId, id);
    await this.prisma.biometricCredential.delete({ where: { id } });
    return { id, deleted: true };
  }

  // On-prem face verification (1:1 against the enrolled employee).
  // `faceMatchThreshold` is resolved per-tenant from anti-spoof settings
  // (falling back to the env-level default) so HR can tune strictness.
  async verifyFace(tenantId: string, employeeId: string, probe: number[]): Promise<{ matched: boolean; score: number }> {
    const credential = await this.prisma.biometricCredential.findUnique({
      where: { tenantId_employeeId_type: { tenantId, employeeId, type: BiometricType.FACE } },
    });

    if (!credential || !credential.isActive) {
      throw new BadRequestException('No active face enrollment for this employee');
    }

    const stored = this.parseEmbedding(credential.reference);
    const score = this.cosineSimilarity(probe, stored);

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { settings: true },
    });
    const tenantThreshold =
      (tenant?.settings as Record<string, any>)?.antiSpoof?.faceMatchThreshold ??
      this.faceMatchThreshold;

    return { matched: score >= tenantThreshold, score };
  }

  // Attendance machine push (fingerprint verified locally on the device).
  // Authenticated via HMAC-SHA256 over the signed payload using a shared device secret.
  async deviceClockIn(tenantId: string, deviceId: string, dto: DeviceClockInDto, signature: string) {
    if (!this.deviceSecret) {
      throw new ForbiddenException('Biometric device integration is not configured');
    }

    const payload = `${dto.employeeId}|${dto.deviceId ?? ''}|${dto.ts}`;
    const expected = createHmac('sha256', this.deviceSecret).update(payload).digest('hex');

    if (!signature || !this.constantTimeEqual(signature, expected)) {
      throw new UnauthorizedException('Invalid device signature');
    }

    if (this.isReplay(dto.deviceId ?? deviceId, dto.ts)) {
      throw new UnauthorizedException('Device nonce expired or already used (possible replay)');
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: dto.employeeId, tenantId },
      select: { id: true },
    });
    if (!employee) {
      throw new BadRequestException('Unknown employee for this tenant');
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const clockInTime = new Date();

    return this.prisma.attendanceRecord.upsert({
      where: { employeeId_date: { employeeId: dto.employeeId, date: today } },
      create: {
        tenantId,
        employeeId: dto.employeeId,
        date: today,
        clockIn: clockInTime,
        clockInMethod: ClockInMethod.FINGERPRINT,
        clockInPhoto: dto.photo,
        status: 'PRESENT' as any,
      },
      update: {
        clockIn: clockInTime,
        clockInMethod: ClockInMethod.FINGERPRINT,
        clockInPhoto: dto.photo,
      },
    });
  }

  private assertValidEmbedding(reference: string): number[] {
    const arr = this.parseEmbedding(reference);
    // Validasi ketat (audit anti-cheating): dimensi tepat, nilai finite,
    // non-degenerasi, dan ternormalisasi L2 — embedding sampah/palsu dari
    // klien termodifikasi ditolak sebelum tersimpan.
    if (arr.length !== this.embeddingDim) {
      throw new BadRequestException(
        `Face embedding harus tepat ${this.embeddingDim} dimensi (diterima ${arr.length})`,
      );
    }
    if (!arr.every((n) => Number.isFinite(n))) {
      throw new BadRequestException('Face embedding mengandung nilai non-finite');
    }
    const norm = Math.sqrt(arr.reduce((sum, v) => sum + v * v, 0));
    if (norm < 1e-6) {
      throw new BadRequestException('Face embedding degenerasi (vektor nol)');
    }
    if (Math.abs(norm - 1) > this.embeddingNormTolerance) {
      throw new BadRequestException('Face embedding harus ternormalisasi L2 (norm ≈ 1)');
    }
    return arr;
  }

  private parseEmbedding(reference: string): number[] {
    try {
      const parsed = JSON.parse(reference);
      if (!Array.isArray(parsed) || parsed.some((n) => typeof n !== 'number')) {
        throw new Error('not a number array');
      }
      return parsed as number[];
    } catch {
      throw new BadRequestException('Face reference must be a JSON array of numbers');
    }
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let dot = 0;
    let na = 0;
    let nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    if (na === 0 || nb === 0) return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  private constantTimeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
  }

  // ============ Device registry (mesin fingerprint) ============

  /** Daftarkan mesin; raw apiKey hanya dikembalikan sekali saat registrasi/rotasi. */
  async registerDevice(
    tenantId: string,
    data: { deviceId: string; name: string; location?: string; vendor?: string },
  ) {
    const existing = await (this.prisma as any).biometricDevice.findUnique({
      where: { tenantId_deviceId: { tenantId, deviceId: data.deviceId } },
    });
    if (existing) throw new BadRequestException('Device ID sudah terdaftar di tenant ini');
    const apiKey = randomBytes(32).toString('hex');
    const device = await (this.prisma as any).biometricDevice.create({
      data: {
        tenantId,
        deviceId: data.deviceId,
        name: data.name,
        location: data.location ?? null,
        vendor: this.normalizeVendor(data.vendor),
        apiKeyHash: createHash('sha256').update(apiKey).digest('hex'),
      },
    });
    return { ...device, apiKey };
  }

  /** Vendor mesin (ZKTECO/HIKVISION/SOLUTION/FINGERSPOT) atau GENERIC. */
  private normalizeVendor(vendor?: string): string {
    if (!vendor) return 'GENERIC';
    const v = vendor.trim().toUpperCase();
    if (v === 'GENERIC' || SUPPORTED_DEVICE_VENDORS.includes(v)) return v;
    throw new BadRequestException(
      `Vendor tidak dikenal: ${vendor}. Gunakan ZKTECO, HIKVISION, SOLUTION, FINGERSPOT, atau GENERIC`,
    );
  }

  async listDevices(tenantId: string) {
    return (this.prisma as any).biometricDevice.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, deviceId: true, name: true, location: true, vendor: true, isActive: true, lastSeenAt: true, createdAt: true },
    });
  }

  async setDeviceActive(tenantId: string, id: string, isActive: boolean) {
    const device = await (this.prisma as any).biometricDevice.findFirst({ where: { id, tenantId } });
    if (!device) throw new NotFoundException('Device tidak ditemukan');
    return (this.prisma as any).biometricDevice.update({ where: { id }, data: { isActive } });
  }

  async rotateDeviceKey(tenantId: string, id: string) {
    const device = await (this.prisma as any).biometricDevice.findFirst({ where: { id, tenantId } });
    if (!device) throw new NotFoundException('Device tidak ditemukan');
    const apiKey = randomBytes(32).toString('hex');
    const updated = await (this.prisma as any).biometricDevice.update({
      where: { id },
      data: { apiKeyHash: createHash('sha256').update(apiKey).digest('hex') },
    });
    return { ...updated, apiKey };
  }

  private async assertDevice(tenantId: string, deviceId: string, apiKey?: string) {
    const device = await (this.prisma as any).biometricDevice.findUnique({
      where: { tenantId_deviceId: { tenantId, deviceId } },
    });
    if (!device || !device.isActive) {
      throw new UnauthorizedException('Device tidak terdaftar atau nonaktif');
    }
    if (apiKey) {
      const hash = createHash('sha256').update(apiKey).digest('hex');
      if (!this.constantTimeEqual(hash, device.apiKeyHash)) {
        throw new UnauthorizedException('Device API key salah');
      }
    }
    await (this.prisma as any).biometricDevice.update({
      where: { id: device.id },
      data: { lastSeenAt: new Date() },
    }).catch(() => undefined);
    return device;
  }

  /** PIN mesin -> karyawan via credential FINGERPRINT (reference = PIN). */
  private async resolveEmployeeByPin(tenantId: string, deviceId: string, pin: string): Promise<string | null> {
    const cred = await this.prisma.biometricCredential.findFirst({
      where: {
        tenantId,
        type: BiometricType.FINGERPRINT as any,
        reference: pin,
        isActive: true,
        OR: [{ deviceId }, { deviceId: null }],
      },
      select: { employeeId: true },
    });
    return cred?.employeeId ?? null;
  }

  /**
   * Ingest batch log mesin (ADMS/push). Auth ganda: device harus terdaftar
   * + HMAC(secret, `${deviceId}|${canonicalJson}`) valid. Idempoten per item
   * via nonce (device|pin|ts|direction); item gagal tidak menggagalkan batch.
   */
  async ingestDeviceLogs(
    tenantId: string,
    deviceId: string,
    apiKey: string | undefined,
    logs: DeviceLogItem[],
    signature: string,
  ) {
    if (!this.deviceSecret) {
      throw new ForbiddenException('Biometric device integration is not configured');
    }
    if (!Array.isArray(logs) || logs.length === 0 || logs.length > 500) {
      throw new BadRequestException('logs harus array 1-500 item');
    }
    await this.assertDevice(tenantId, deviceId, apiKey);
    const canonical = JSON.stringify(logs);
    const expected = createHmac('sha256', this.deviceSecret).update(`${deviceId}|${canonical}`).digest('hex');
    if (!signature || !this.constantTimeEqual(signature, expected)) {
      throw new UnauthorizedException('Invalid batch signature');
    }

    const results = await this.applyDeviceLogs(tenantId, deviceId, logs);
    const ok = results.filter((r) => r.ok).length;
    return { total: logs.length, ok, failed: logs.length - ok, results };
  }

  /**
   * Terima push dari mesin branded (ZKTeco ADMS, Solution ADMS, Fingerspot
   * iFingers/ZK-firmware, Hikvision ISAPI HTTP-notify). SN mesin dipetakan ke
   * device terdaftar; comm key (pushcommkey/x-comm-key) diverifikasi
   * constant-time terhadap apiKeyHash. Firmware ADMS tidak selalu mengulang
   * comm key pada POST data — set BIOMETRIC_REQUIRE_COMMKEY=true untuk mode
   * ketat. Balasan mengikuti ekspektasi firmware (mis. "OK <n>" untuk ZK).
   */
  async ingestVendorPush(
    tenantId: string,
    vendor: string,
    push: DevicePushRequest,
  ): Promise<DevicePushResponse> {
    const adapter = getDeviceAdapter(vendor);
    const sn = String(push.sn ?? '').trim();
    if (!sn) throw new UnauthorizedException('SN mesin tidak ditemukan pada request');

    const device = await (this.prisma as any).biometricDevice.findUnique({
      where: { tenantId_deviceId: { tenantId, deviceId: sn } },
    });
    if (!device || !device.isActive) {
      throw new UnauthorizedException(
        'Mesin tidak terdaftar atau nonaktif untuk tenant ini (cek pendaftaran device & vendor)',
      );
    }

    const commKey =
      push.query.pushcommkey ||
      push.query.commkey ||
      push.query.key ||
      push.headers['x-comm-key'] ||
      push.headers['x-device-key'];
    if (commKey) {
      const hash = createHash('sha256').update(commKey).digest('hex');
      if (!this.constantTimeEqual(hash, device.apiKeyHash)) {
        throw new UnauthorizedException('Comm key mesin salah');
      }
    } else if (this.requireVendorCommKey) {
      throw new UnauthorizedException('Comm key mesin wajib (BIOMETRIC_REQUIRE_COMMKEY=true)');
    }

    await (this.prisma as any).biometricDevice
      .update({ where: { id: device.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);

    // Handshake/init (GET cdata ala ZK, atau body kosong) → balas konfigurasi.
    if (adapter.isHandshake(push)) {
      return adapter.buildHandshake(sn);
    }

    const punches = adapter.parsePush(push).slice(0, 500);
    const results = await this.applyDeviceLogs(tenantId, sn, punches, { backfill: true });
    return adapter.buildPushResponse(push, punches, results);
  }

  /**
   * Pipeline inti ingest: mapping devicePin→karyawan, anti-replay nonce per
   * (deviceId|employee|direction|ts), upsert clockIn/clockOut harian. Item
   * gagal tidak menggagalkan batch (per-item results).
   * `backfill=true` (jalur vendor ADMS): timestamp lampau SAH — mesin menaruh
   * log tertunda setelah reboot/offline; hanya nonce ganda & waktu masa depan
   * yang ditolak. Jalur generik HMAC tetap ketat (skew ±BIOMETRIC_CLOCK_SKEW_MS).
   */
  private async applyDeviceLogs(
    tenantId: string,
    deviceId: string,
    logs: DeviceLogItem[],
    opts?: { backfill?: boolean },
  ) {
    const results: Array<{ index: number; ok: boolean; employeeId?: string; error?: string }> = [];
    for (let i = 0; i < logs.length; i++) {
      const log = logs[i];
      try {
        const employeeId =
          log.employeeId ??
          (log.devicePin ? await this.resolveEmployeeByPin(tenantId, log.deviceId ?? deviceId, log.devicePin) : null);
        if (!employeeId) throw new BadRequestException('Karyawan tidak dikenali (butuh employeeId atau devicePin terdaftar)');
        const nonceKey = `${log.deviceId ?? deviceId}|${employeeId}|${log.direction}`;
        const ts = Number(log.ts);
        const replay = opts?.backfill
          ? ts > Date.now() + this.maxClockSkewMs || this.isDuplicateNonce(nonceKey, ts)
          : this.isReplay(nonceKey, ts);
        if (replay) {
          throw new BadRequestException('Duplikat (replay)');
        }
        const day = new Date(Number(log.ts));
        day.setHours(0, 0, 0, 0);
        const at = new Date(Number(log.ts));
        if (log.direction === 'in') {
          // Opsional: scan masuk berikutnya jauh setelah clockIn → clock-out
          // otomatis (untuk mesin tanpa arah in/out, mis. Hikvision).
          const gapMs = this.autoClockOutAfterMin * 60 * 1000;
          if (gapMs > 0) {
            const existing = await this.prisma.attendanceRecord.findUnique({
              where: { employeeId_date: { employeeId, date: day } },
              select: { clockIn: true },
            });
            if (existing?.clockIn && at.getTime() - new Date(existing.clockIn).getTime() >= gapMs) {
              await this.prisma.attendanceRecord.upsert({
                where: { employeeId_date: { employeeId, date: day } },
                create: {
                  tenantId, employeeId, date: day,
                  clockIn: at, clockInMethod: 'FINGERPRINT', clockInPhoto: log.photo,
                  clockOut: at, clockOutMethod: 'FINGERPRINT', clockOutPhoto: log.photo,
                  status: 'PRESENT' as any,
                },
                update: { clockOut: at, clockOutMethod: 'FINGERPRINT', clockOutPhoto: log.photo },
              });
              results.push({ index: i, ok: true, employeeId });
              continue;
            }
          }
          await this.prisma.attendanceRecord.upsert({
            where: { employeeId_date: { employeeId, date: day } },
            create: {
              tenantId, employeeId, date: day,
              clockIn: at, clockInMethod: 'FINGERPRINT', clockInPhoto: log.photo,
              status: 'PRESENT' as any,
            },
            update: { clockIn: at, clockInMethod: 'FINGERPRINT', clockInPhoto: log.photo },
          });
        } else {
          await this.prisma.attendanceRecord.upsert({
            where: { employeeId_date: { employeeId, date: day } },
            create: {
              tenantId, employeeId, date: day,
              clockOut: at, clockOutMethod: 'FINGERPRINT', clockOutPhoto: log.photo,
              status: 'PRESENT' as any,
            },
            update: { clockOut: at, clockOutMethod: 'FINGERPRINT', clockOutPhoto: log.photo },
          });
        }
        results.push({ index: i, ok: true, employeeId });
      } catch (err) {
        results.push({ index: i, ok: false, error: (err as Error).message });
      }
    }
    return results;
  }
}

