import {
  Injectable,
  Logger,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import * as QRCode from 'qrcode';

/**
 * QR attendance token (gap parity "QR attendance" Talenta):
 * 1. Admin/kiosk minta GET /attendance/qr-token → token HMAC berbasis jendela
 *    waktu (rotasi otomatis tiap ATTENDANCE_QR_INTERVAL_MS, default 2 menit).
 * 2. Karyawan scan QR tersebut dengan kamera aplikasi → token dikirim saat
 *    clock-in dengan method=QR.
 * 3. Server memverifikasi HMAC tenant + jendela waktu (aktif atau jendela
 *    sebelumnya untuk toleransi rotasi tepat di batas) dan menegakkan
 *    SINGLE-USE per karyawan per jendela — tanpa token valid, method QR
 *    ditolak (menutup gap "QR diterima tanpa validasi").
 *
 * Token divalidasi via HMAC sehingga aman lintas proses selama secret sama;
 * status sekali-pakai disimpan in-memory (konsisten dengan replay-nonce di
 * BiometricService dan challenge di LivenessService).
 */
@Injectable()
export class QrTokenService {
  private readonly logger = new Logger(QrTokenService.name);
  private readonly secret: string;
  private readonly intervalMs: number;
  /** key `${tenantId}|${employeeId}|${window}` → epoch ms kedaluwarsa. */
  private readonly used = new Map<string, number>();

  constructor(private readonly config: ConfigService) {
    this.secret =
      this.config.get<string>('ATTENDANCE_QR_SECRET') ||
      this.config.get<string>('JWT_SECRET') ||
      randomBytes(32).toString('hex'); // fallback: valid dalam satu proses
    this.intervalMs = Number(this.config.get('ATTENDANCE_QR_INTERVAL_MS', 120_000));
  }

  /** Terbitkan token QR untuk jendela waktu saat ini (ditampilkan kiosk). */
  issue(tenantId: string) {
    this.gc();
    const window = this.currentWindow();
    const expiresAt = (window + 1) * this.intervalMs;
    return {
      token: `${window}.${this.sign(`${tenantId}|${window}`)}`,
      window,
      expiresAt: new Date(expiresAt).toISOString(),
      intervalMs: this.intervalMs,
    };
  }

  /** Render token QR sebagai data URL (SVG) untuk ditampilkan di UI kiosk. */
  async toDataUrl(token: string): Promise<string | null> {
    try {
      // toString (SVG) dipilih daripada toDataURL karena tidak butuh
      // dependency opsional `canvas` di lingkungan server Node.
      const svg = await QRCode.toString(token, { type: 'svg', margin: 1 });
      return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
    } catch (err) {
      this.logger.warn(`Gagal render QR token: ${(err as Error).message}`);
      return null;
    }
  }

  /**
   * Validasi + konsumsi token (sekali pakai per karyawan per jendela).
   * Dipanggil service sebelum record QR ditulis.
   */
  consume(tenantId: string, employeeId: string, token?: string): void {
    this.gc();
    if (!token) {
      throw new ForbiddenException(
        'Metode QR membutuhkan qrToken — scan QR absensi yang ditampilkan di kiosk/admin',
      );
    }
    const [winStr, sig] = token.split('.');
    const window = Number(winStr);
    if (!winStr || !sig || !Number.isInteger(window) || window < 0) {
      throw new UnauthorizedException('Token QR tidak valid');
    }
    const current = this.currentWindow();
    // Toleransi jendela sebelumnya agar scan tepat saat rotasi tidak gagal.
    if (window !== current && window !== current - 1) {
      throw new UnauthorizedException('Token QR kedaluwarsa — scan ulang QR terbaru');
    }
    const expected = this.sign(`${tenantId}|${window}`);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException('Token QR tidak valid');
    }
    const key = `${tenantId}|${employeeId}|${window}`;
    if (this.used.has(key)) {
      throw new ForbiddenException('Token QR sudah dipakai — scan ulang QR terbaru');
    }
    this.used.set(key, Date.now() + this.intervalMs * 2);
  }

  private currentWindow(): number {
    return Math.floor(Date.now() / this.intervalMs);
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  private gc(): void {
    const now = Date.now();
    for (const [key, expiresAt] of this.used) {
      if (expiresAt <= now) this.used.delete(key);
    }
  }
}
