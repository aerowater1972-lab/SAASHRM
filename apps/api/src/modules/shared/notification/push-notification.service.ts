import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@common/prisma/prisma.service';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface ExpoPushTicket {
  status: 'ok' | 'error';
  details?: { error?: string };
  message?: string;
}

/**
 * Push notification ESS via Expo Push API (gap parity "push notification"
 * Talenta — sebelumnya expo-notifications terpasang di mobile tapi tidak
 * pernah dipakai; notifikasi hanya in-app/email).
 *
 * Kontrak:
 * - register(): simpan token per perangkat (unique employeeId+token);
 * - sendToEmployee(): kirim best-effort ke semua token aktif karyawan;
 *   token yang dibalas DeviceNotRegistered dicabut otomatis;
 * - kegagalan jaringan TIDAK melempar error (notifikasi tidak boleh
 *   menggagalkan bisnis flow — pola best-effort sama seperti
 *   notifyHrOfSuspicion).
 */
@Injectable()
export class PushNotificationService {
  private readonly logger = new Logger(PushNotificationService.name);
  private readonly enabled: boolean;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.enabled =
      String(config.get('PUSH_NOTIFICATIONS_ENABLED', 'true')).toLowerCase() !== 'false';
  }

  async register(employeeId: string, token: string, platform = 'EXPO') {
    if (typeof token !== 'string' || !token.startsWith('ExpoPushToken[')) {
      throw new BadRequestException('Bukan Expo push token yang valid');
    }
    return this.prisma.devicePushToken.upsert({
      where: { employeeId_token: { employeeId, token } },
      create: { employeeId, token, platform },
      update: { platform, lastUsedAt: new Date(), revokedAt: null },
    });
  }

  async unregister(employeeId: string, token: string) {
    return this.prisma.devicePushToken.updateMany({
      where: { employeeId, token },
      data: { revokedAt: new Date() },
    });
  }

  async listDevices(employeeId: string) {
    return this.prisma.devicePushToken.findMany({
      where: { employeeId, revokedAt: null },
      select: { id: true, platform: true, lastUsedAt: true, createdAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  /** Kirim push ke semua token aktif karyawan. Selalu resolve (best-effort). */
  async sendToEmployee(
    employeeId: string,
    title: string,
    body: string,
    data?: Record<string, any>,
  ): Promise<{ sent: number }> {
    if (!this.enabled) return { sent: 0 };
    try {
      const tokens = await this.prisma.devicePushToken.findMany({
        where: { employeeId, revokedAt: null },
        select: { id: true, token: true },
      });
      if (tokens.length === 0) return { sent: 0 };

      const res = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(
          tokens.map((t) => ({
            to: t.token,
            title,
            body,
            sound: 'default',
            data: data ?? {},
          })),
        ),
      });
      const json = (await res.json()) as { data?: ExpoPushTicket[] };
      const tickets = Array.isArray(json?.data) ? json.data : [];

      let sent = 0;
      const revokeIds: string[] = [];
      tickets.forEach((ticket, i) => {
        if (ticket?.status === 'ok') {
          sent++;
        } else if (ticket?.details?.error === 'DeviceNotRegistered' && tokens[i]) {
          revokeIds.push(tokens[i].id);
        }
      });
      if (revokeIds.length > 0) {
        await this.prisma.devicePushToken.updateMany({
          where: { id: { in: revokeIds } },
          data: { revokedAt: new Date() },
        });
      }
      return { sent };
    } catch (err) {
      this.logger.warn(`Push ke ${employeeId} gagal: ${(err as Error).message}`);
      return { sent: 0 };
    }
  }
}
