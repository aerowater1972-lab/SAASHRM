import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BiometricService } from './biometric.service';
import { LivenessService } from './liveness.service';
import { PrismaService } from '@common/prisma/prisma.service';
import { BiometricType } from '../dto/biometric.dto';

/**
 * Unit test BiometricService — hardening anti-cheating:
 * 1) validasi embedding ketat (dimensi/finite/norm L2),
 * 2) liveness WAJIB saat enrollment FACE (self & admin).
 */
describe('BiometricService - enroll hardening', () => {
  const TENANT = 't-1';
  const EMP = 'e-1';
  const ACTOR = 'admin-emp';

  const unitVector = (dim = 128) => Array.from({ length: dim }, (_, i) => (i === 0 ? 1 : 0));

  let service: BiometricService;
  let prisma: any;
  let liveness: { assertToken: jest.Mock };

  beforeEach(async () => {
    prisma = {
      biometricCredential: {
        upsert: jest.fn().mockImplementation(({ create }: any) => Promise.resolve({ id: 'cred-1', ...create })),
      },
      // P0 batch 2: resolveServerEmbedding mencari embedding dari sesi server.
      // Default null → pakai embedding klien (perilaku lama) kecuali test khusus.
      faceLivenessSession: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    liveness = {
      assertToken: jest.fn((_t: string, _e: string, token?: string) => {
        // Cerminkan perilaku LivenessService asli: token wajib ada.
        if (!token) throw new ForbiddenException('Liveness challenge wajib');
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BiometricService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((_k: string, d?: any) => d) },
        },
        { provide: LivenessService, useValue: liveness },
      ],
    }).compile();

    service = module.get<BiometricService>(BiometricService);
  });

  afterEach(() => jest.clearAllMocks());

  // ——— validasi embedding ketat ———

  it('menolak embedding dengan dimensi salah', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify([1, 0])),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.biometricCredential.upsert).not.toHaveBeenCalled();
  });

  it('menolak embedding non-finite (NaN/Infinity)', async () => {
    const bad = JSON.stringify([...(unitVector(127)), NaN]);
    await expect(service.enroll(TENANT, EMP, BiometricType.FACE, bad)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('menolak embedding degenerasi (vektor nol)', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(new Array(128).fill(0))),
    ).rejects.toThrow(BadRequestException);
  });

  it('menolak embedding tidak ternormalisasi L2', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(new Array(128).fill(5))),
    ).rejects.toThrow(BadRequestException);
  });

  it('menerima embedding 128-d ternormalisasi L2', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(unitVector()), undefined, 'tok'),
    ).resolves.toBeDefined();
    expect(prisma.biometricCredential.upsert).toHaveBeenCalled();
  });

  it('FINGERPRINT tidak divalidasi sebagai embedding wajah', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FINGERPRINT, 'raw-template'),
    ).resolves.toBeDefined();
  });

  // ——— liveness wajib saat enroll ———

  it('self-enroll FACE tanpa livenessToken ditolak (LIVENESS_REQUIRE_TOKEN default true)', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(unitVector())),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.biometricCredential.upsert).not.toHaveBeenCalled();
  });

  it('self-enroll FACE dengan livenessToken valid lolos + token diikat ke employee', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(unitVector()), undefined, 'tok-1'),
    ).resolves.toBeDefined();
    expect(liveness.assertToken).toHaveBeenCalledWith(TENANT, EMP, 'tok-1');
  });

  it('admin-enroll FACE wajib liveness token milik actor (bukan target)', async () => {
    await expect(
      service.enroll(
        TENANT,
        EMP,
        BiometricType.FACE,
        JSON.stringify(unitVector()),
        undefined,
        undefined,
        ACTOR,
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(liveness.assertToken).not.toHaveBeenCalledWith(TENANT, EMP, undefined);
  });

  it('admin-enroll FACE dengan token actor valid lolos', async () => {
    await expect(
      service.enroll(
        TENANT,
        EMP,
        BiometricType.FACE,
        JSON.stringify(unitVector()),
        undefined,
        'admin-tok',
        ACTOR,
      ),
    ).resolves.toBeDefined();
    expect(liveness.assertToken).toHaveBeenCalledWith(TENANT, ACTOR, 'admin-tok');
  });

  it('admin-enroll FINGERPRINT tidak butuh liveness', async () => {
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FINGERPRINT, 'tpl', undefined, undefined, ACTOR),
    ).resolves.toBeDefined();
    expect(liveness.assertToken).not.toHaveBeenCalled();
  });

  it('admin-enroll oleh akun tanpa employeeId (sysadmin) → token wajib milik employee target', async () => {
    // actor undefined diperlakukan sebagai jalur self: token harus diterbitkan
    // untuk employee target (karyawan melakukan liveness di device-nya).
    await expect(
      service.enroll(TENANT, EMP, BiometricType.FACE, JSON.stringify(unitVector())),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.enroll(
        TENANT,
        EMP,
        BiometricType.FACE,
        JSON.stringify(unitVector()),
        undefined,
        'target-tok',
        undefined as any,
      ),
    ).resolves.toBeDefined();
    expect(liveness.assertToken).toHaveBeenCalledWith(TENANT, EMP, 'target-tok');
  });

  // ——— P0 batch 2: embedding palsu ditutup oleh embedding hasil server ———

  it('embedding dari sesi server MENIMPA embedding klien (anti embedding palsu)', async () => {
    // Vektor server berbeda dari vektor klien; server yang dipakai menyimpan.
    const serverVec = Array.from({ length: 128 }, (_, i) => (i === 1 ? 1 : 0));
    prisma.faceLivenessSession.findFirst.mockResolvedValueOnce({
      embedding: JSON.stringify(serverVec),
    });
    const clientVec = Array.from({ length: 128 }, (_, i) => (i === 0 ? 1 : 0));

    await service.enroll(
      TENANT,
      EMP,
      BiometricType.FACE,
      JSON.stringify(clientVec),
      undefined,
      'server-tok',
    );

    const savedRef = prisma.biometricCredential.upsert.mock.calls[0][0].create.reference;
    expect(JSON.parse(savedRef)).toEqual(serverVec);
    // Bukan embedding klien.
    expect(JSON.parse(savedRef)).not.toEqual(clientVec);
  });

  it('tanpa sesi server → embedding klien dipakai (perilaku lama)', async () => {
    prisma.faceLivenessSession.findFirst.mockResolvedValueOnce(null);
    const clientVec = unitVector();
    await service.enroll(
      TENANT,
      EMP,
      BiometricType.FACE,
      JSON.stringify(clientVec),
      undefined,
      'client-tok',
    );
    const savedRef = prisma.biometricCredential.upsert.mock.calls[0][0].create.reference;
    expect(JSON.parse(savedRef)).toEqual(clientVec);
  });
});
