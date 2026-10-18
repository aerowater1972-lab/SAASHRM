import { Test, TestingModule } from '@nestjs/testing';
import { createHash } from 'crypto';
import { BiometricService } from './biometric.service';
import { LivenessService } from './liveness.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

describe('BiometricService - vendor device push (ADMS/ISAPI)', () => {
  let service: BiometricService;
  const COMM_KEY = 'comm-key-abc';

  const mockPrisma: any = {
    biometricDevice: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    biometricCredential: { findFirst: jest.fn() },
    attendanceRecord: { upsert: jest.fn(), findUnique: jest.fn() },
  };
  const mockConfig = { get: jest.fn((_key: string, fallback?: any) => fallback) };
  const mockLiveness = { assertToken: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BiometricService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfig },
        { provide: LivenessService, useValue: mockLiveness },
      ],
    }).compile();
    service = module.get<BiometricService>(BiometricService);
  });

  afterEach(() => jest.clearAllMocks());

  const device = (over: any = {}) => ({
    id: 'dev-1', tenantId: 't1', deviceId: 'ZK-001', name: 'Lobby',
    apiKeyHash: createHash('sha256').update(COMM_KEY).digest('hex'),
    isActive: true, ...over,
  });

  const push = (over: any = {}) => ({
    sn: 'ZK-001',
    method: 'POST',
    query: { SN: 'ZK-001', table: 'ATTLOG', Stamp: '10' } as Record<string, string | undefined>,
    headers: {} as Record<string, string | undefined>,
    bodyText: '',
    ...over,
  });

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ` +
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

  it('handshake (GET) returns ADMS config after verifying comm key', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    const res = await service.ingestVendorPush('t1', 'ZKTECO', push({
      method: 'GET',
      query: { SN: 'ZK-001', options: 'all', pushcommkey: COMM_KEY },
    }));
    expect(res.body).toContain('GET OPTION FROM: ZK-001');
    expect(mockPrisma.biometricDevice.update).toHaveBeenCalled(); // lastSeenAt
  });

  it('rejects unknown/unregistered SN', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(null);
    await expect(service.ingestVendorPush('t1', 'ZKTECO', push())).rejects.toThrow('tidak terdaftar');
  });

  it('rejects inactive device', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device({ isActive: false }));
    await expect(service.ingestVendorPush('t1', 'ZKTECO', push())).rejects.toThrow('nonaktif');
  });

  it('rejects wrong comm key when provided', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    await expect(
      service.ingestVendorPush('t1', 'ZKTECO', push({ headers: { 'x-comm-key': 'wrong' } })),
    ).rejects.toThrow('Comm key mesin salah');
  });

  it('maps ATTLOG push to attendance upsert and answers OK <n>', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    mockPrisma.biometricCredential.findFirst.mockResolvedValue({ employeeId: 'emp-1' });
    mockPrisma.attendanceRecord.upsert.mockImplementation((args: any) => Promise.resolve({ id: 'att-1', ...args.create }));

    const res = await service.ingestVendorPush('t1', 'ZKTECO', push({ bodyText: `1001\t${fmt(new Date())}\t0\t1\t` }));
    expect(res.body).toBe('OK 1\r\n');
    expect(mockPrisma.attendanceRecord.upsert).toHaveBeenCalledTimes(1);
    const arg = mockPrisma.attendanceRecord.upsert.mock.calls[0][0];
    expect(arg.update).toMatchObject({ clockInMethod: 'FINGERPRINT' });
    expect(arg.update.clockIn).toBeInstanceOf(Date);
  });

  it('maps checkout status (1) to clockOut and flags replays', async () => {
    const now = new Date();
    // Catatan: isReplay menolak ts dengan selisih > BIOMETRIC_CLOCK_SKEW_MS
    // (default 5 menit) — pakai waktu dekat `now`.
    const inLine = `1001\t${fmt(new Date(now.getTime() - 60 * 1000))}\t0\t1\t`;
    const outLine = `1001\t${fmt(now)}\t1\t1\t`;
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    mockPrisma.biometricCredential.findFirst.mockResolvedValue({ employeeId: 'emp-1' });
    mockPrisma.attendanceRecord.upsert.mockImplementation((args: any) => Promise.resolve({ id: 'att-1', ...args.create }));

    await service.ingestVendorPush('t1', 'ZKTECO', push({ bodyText: `${inLine}\n${outLine}` }));
    expect(mockPrisma.attendanceRecord.upsert).toHaveBeenCalledTimes(2);
    expect(mockPrisma.attendanceRecord.upsert.mock.calls[1][0].update).toHaveProperty('clockOut');

    // Push ulang body yang sama → kedua baris terdeteksi replay (nonce per ts).
    mockPrisma.attendanceRecord.upsert.mockClear();
    await service.ingestVendorPush('t1', 'ZKTECO', push({ bodyText: `${inLine}\n${outLine}` }));
    expect(mockPrisma.attendanceRecord.upsert).not.toHaveBeenCalled();
  });

  it('accepts backfilled logs older than skew (ADMS after offline/reboot)', async () => {
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 jam lalu — valid utk backfill
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    mockPrisma.biometricCredential.findFirst.mockResolvedValue({ employeeId: 'emp-1' });
    mockPrisma.attendanceRecord.upsert.mockImplementation((args: any) => Promise.resolve({ id: 'att-1', ...args.create }));
    const res = await service.ingestVendorPush('t1', 'ZKTECO', push({ bodyText: `1001\t${fmt(old)}\t0\t1\t` }));
    expect(res.body).toBe('OK 1\r\n');
    expect(mockPrisma.attendanceRecord.upsert).toHaveBeenCalledTimes(1);
  });

  it('rejects unknown PIN gracefully per item (OK response, no upsert)', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    mockPrisma.biometricCredential.findFirst.mockResolvedValue(null); // PIN tak terdaftar
    const res = await service.ingestVendorPush('t1', 'ZKTECO', push({ bodyText: `9999\t${fmt(new Date())}\t0\t1\t` }));
    expect(res.body).toBe('OK 1\r\n');
    expect(mockPrisma.attendanceRecord.upsert).not.toHaveBeenCalled();
  });

  it('Hikvision XML event maps employeeNoString to attendance', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device({ deviceId: 'HIK-MAC' }));
    mockPrisma.biometricDevice.update.mockResolvedValue({});
    mockPrisma.biometricCredential.findFirst.mockResolvedValue({ employeeId: 'emp-9' });
    mockPrisma.attendanceRecord.upsert.mockImplementation((args: any) => Promise.resolve({ id: 'att-9', ...args.create }));
    // Waktu event dibuat dinamis agar lolos guard skew 5 menit.
    const xml = `<?xml version="1.0"?><EventNotificationAlert><majorType>5</majorType><minorType>1</minorType><time>${new Date().toISOString()}</time><employeeNoString>100054</employeeNoString></EventNotificationAlert>`;
    const res = await service.ingestVendorPush('t1', 'HIKVISION', push({ sn: 'HIK-MAC', bodyText: xml }));
    expect(res.body).toContain('OK');
    expect(mockPrisma.attendanceRecord.upsert).toHaveBeenCalledTimes(1);
    expect(mockPrisma.attendanceRecord.upsert.mock.calls[0][0].update.clockIn).toBeInstanceOf(Date);
  });

  it('BIOMETRIC_REQUIRE_COMMKEY=true demands comm key on every request', async () => {
    mockConfig.get.mockImplementation((key: string, fallback?: any) =>
      key === 'BIOMETRIC_REQUIRE_COMMKEY' ? 'true' : fallback,
    );
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BiometricService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfig },
        { provide: LivenessService, useValue: mockLiveness },
      ],
    }).compile();
    const strict = module.get<BiometricService>(BiometricService);
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(device());
    await expect(strict.ingestVendorPush('t1', 'ZKTECO', push())).rejects.toThrow('Comm key mesin wajib');
  });

  it('registerDevice stores vendor and rejects unknown vendor', async () => {
    mockPrisma.biometricDevice.findUnique.mockResolvedValue(null);
    mockPrisma.biometricDevice.create.mockImplementation((args: any) => Promise.resolve({ id: 'dev-2', ...args.data }));
    const res: any = await service.registerDevice('t1', { deviceId: 'ZK-002', name: 'X', vendor: 'zkteco' });
    expect(res.vendor).toBe('ZKTECO');
    await expect(
      service.registerDevice('t1', { deviceId: 'ZK-003', name: 'Y', vendor: 'ACME' }),
    ).rejects.toThrow('Vendor tidak dikenal');
  });
});
