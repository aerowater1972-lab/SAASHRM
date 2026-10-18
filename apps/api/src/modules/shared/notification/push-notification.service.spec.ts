import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { PushNotificationService } from './push-notification.service';

describe('PushNotificationService', () => {
  let service: PushNotificationService;
  const originalFetch = (global as any).fetch;

  const mockPrisma = {
    devicePushToken: {
      upsert: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn(),
    },
  };

  const mockConfig = {
    get: jest.fn((key: string, defaultValue?: any) => defaultValue),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PushNotificationService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfig },
      ],
    }).compile();

    service = module.get<PushNotificationService>(PushNotificationService);
    // Selalu pasang fetch tiruan per test (asli di-restore di afterEach).
    (global as any).fetch = jest.fn();
  });

  afterEach(() => {
    (global as any).fetch = originalFetch;
    jest.clearAllMocks();
  });

  describe('register', () => {
    it('menolak token yang bukan Expo push token', async () => {
      await expect(service.register('emp-1', 'not-a-token')).rejects.toThrow(BadRequestException);
      expect(mockPrisma.devicePushToken.upsert).not.toHaveBeenCalled();
    });

    it('upsert token Expo (unique per employee+token)', async () => {
      mockPrisma.devicePushToken.upsert.mockResolvedValue({ id: 'tok-1' });
      const token = 'ExpoPushToken[xxxxxxxxxxxxxxxxxxxxxx]';
      await expect(service.register('emp-1', token, 'android')).resolves.toEqual({ id: 'tok-1' });
      expect(mockPrisma.devicePushToken.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { employeeId_token: { employeeId: 'emp-1', token } },
          create: { employeeId: 'emp-1', token, platform: 'android' },
        }),
      );
    });
  });

  describe('sendToEmployee', () => {
    it('tanpa token aktif → tidak memanggil Expo', async () => {
      mockPrisma.devicePushToken.findMany.mockResolvedValue([]);
      await expect(service.sendToEmployee('emp-1', 'Judul', 'Badan')).resolves.toEqual({ sent: 0 });
      expect((global as any).fetch).not.toBeCalled();
    });

    it('mengirim payload ke Expo dan menghitung ticket ok', async () => {
      mockPrisma.devicePushToken.findMany.mockResolvedValue([
        { id: 't1', token: 'ExpoPushToken[a]' },
        { id: 't2', token: 'ExpoPushToken[b]' },
      ]);
      (global as any).fetch = jest.fn().mockResolvedValue({
        json: async () => ({
          data: [{ status: 'ok' }, { status: 'ok' }],
        }),
      });

      const result = await service.sendToEmployee('emp-1', 'Judul', 'Badan', { k: 'v' });
      expect(result).toEqual({ sent: 2 });
      const [url, init] = (global as any).fetch.mock.calls[0];
      expect(url).toContain('/api/v2/push/send');
      const messages = JSON.parse(init.body);
      expect(messages).toHaveLength(2);
      expect(messages[0]).toMatchObject({ to: 'ExpoPushToken[a]', title: 'Judul', body: 'Badan' });
    });

    it('mencabut token yang dibalas DeviceNotRegistered', async () => {
      mockPrisma.devicePushToken.findMany.mockResolvedValue([
        { id: 't1', token: 'ExpoPushToken[expired]' },
      ]);
      (global as any).fetch = jest.fn().mockResolvedValue({
        json: async () => ({
          data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }],
        }),
      });

      const result = await service.sendToEmployee('emp-1', 'Judul', 'Badan');
      expect(result).toEqual({ sent: 0 });
      expect(mockPrisma.devicePushToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { in: ['t1'] } },
          data: { revokedAt: expect.any(Date) },
        }),
      );
    });

    it('kegagalan jaringan tetap resolve (best-effort, tidak melempar)', async () => {
      mockPrisma.devicePushToken.findMany.mockResolvedValue([
        { id: 't1', token: 'ExpoPushToken[a]' },
      ]);
      (global as any).fetch = jest.fn().mockRejectedValue(new Error('network down'));
      await expect(service.sendToEmployee('emp-1', 'Judul', 'Badan')).resolves.toEqual({ sent: 0 });
    });

    it('dapat dimatikan via PUSH_NOTIFICATIONS_ENABLED=false', async () => {
      mockConfig.get.mockImplementation((key: string, def?: any) =>
        key === 'PUSH_NOTIFICATIONS_ENABLED' ? 'false' : def,
      );
      const disabled = new PushNotificationService(mockPrisma as any, mockConfig as any);
      await expect(disabled.sendToEmployee('emp-1', 'J', 'B')).resolves.toEqual({ sent: 0 });
      expect(mockPrisma.devicePushToken.findMany).not.toHaveBeenCalled();
    });
  });
});
