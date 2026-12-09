import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@common/prisma/prisma.service';
import { LivenessService } from './liveness.service';
import { FacePipelineService } from './face-pipeline.service';
import { MockFaceProvider } from './face/mock-face.provider';
import { FACE_PROVIDER_TOKEN } from './face/face-provider.factory';

const TENANT = 't-1';
const EMP = 'e-1';

const frames = (n = 3) => Array.from({ length: n }, (_, i) => ({ data: `frame-${i}`, at: 1000 + i }));

describe('FacePipelineService - server-side liveness (P0 batch 2)', () => {
  const build = async (cfg: Record<string, any> = {}) => {
    const config = {
      get: jest.fn((key: string, def?: any) => (key in cfg ? cfg[key] : def)),
    };
    const store: any = { sessions: new Map<string, any>() };
    const prisma: any = {
      employee: {
        findMany: jest.fn(() => Promise.resolve([])),
      },
      tenant: {
        findUnique: jest.fn(() => Promise.resolve(null)),
      },
      faceLivenessSession: {
        create: jest.fn(({ data }: any) => {
          const id = `s-${store.sessions.size + 1}`;
          const row = { id, ...data };
          store.sessions.set(id, row);
          return Promise.resolve(row);
        }),
        findFirst: jest.fn(({ where }: any) =>
          Promise.resolve(store.sessions.get(where.id) ?? null),
        ),
        update: jest.fn(({ where, data }: any) => {
          const row = store.sessions.get(where.id);
          Object.assign(row, data);
          return Promise.resolve(row);
        }),
      },
    };
    const liveness = {
      issueServerToken: jest.fn(() => ({
        token: '999.nonce.sig',
        expiresAt: new Date(Date.now() + 120_000),
      })),
    };
    const provider = new MockFaceProvider(128, 3, 0.9);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FacePipelineService,
        { provide: ConfigService, useValue: config },
        { provide: PrismaService, useValue: prisma },
        { provide: LivenessService, useValue: liveness },
        { provide: FACE_PROVIDER_TOKEN, useValue: provider },
      ],
    }).compile();
    return {
      service: module.get(FacePipelineService),
      prisma,
      liveness,
      store,
    };
  };

  it('FACE_PROVIDER=off → pipeline nonaktif, startSession ditolak', async () => {
    const { service } = await build({ FACE_PROVIDER: 'off' });
    expect(service.enabled).toBe(false);
    await expect(service.startSession(TENANT, EMP, 'ENROLL')).rejects.toThrow(BadRequestException);
  });

  it('startSession membuat sesi PENDING + mengembalikan minFrames', async () => {
    const { service, prisma } = await build({ FACE_PROVIDER: 'mock' });
    expect(service.enabled).toBe(true);
    const res = await service.startSession(TENANT, EMP, 'ENROLL');
    expect(res.sessionId).toBeTruthy();
    expect(res.minFrames).toBe(3);
    expect(prisma.faceLivenessSession.create).toHaveBeenCalled();
  });

  it('completeSession: frame cukup + LIVE → status VERIFIED + token server diterbitkan', async () => {
    const { service, prisma, liveness, store } = await build({ FACE_PROVIDER: 'mock' });
    const { sessionId } = await service.startSession(TENANT, EMP, 'ENROLL');
    const res = await service.completeSession(TENANT, EMP, sessionId, frames(3));
    expect(res.live).toBe(true);
    expect(res.livenessToken).toBe('999.nonce.sig');
    expect(res.serverEmbedding).toBe(true);
    expect(liveness.issueServerToken).toHaveBeenCalledWith(TENANT, EMP);
    const row = store.sessions.get(sessionId);
    expect(row.status).toBe('VERIFIED');
    expect(row.live).toBe(true);
    expect(row.embedding).toBeTruthy();
    expect(JSON.parse(row.embedding)).toHaveLength(128);
  });

  it('completeSession: frame kurang → ditolak (BadRequest)', async () => {
    const { service } = await build({ FACE_PROVIDER: 'mock' });
    const { sessionId } = await service.startSession(TENANT, EMP, 'ENROLL');
    await expect(service.completeSession(TENANT, EMP, sessionId, frames(1))).rejects.toThrow(
      BadRequestException,
    );
  });

  it('completeSession: sesi sudah diproses → ditolak', async () => {
    const { service } = await build({ FACE_PROVIDER: 'mock' });
    const { sessionId } = await service.startSession(TENANT, EMP, 'ENROLL');
    await service.completeSession(TENANT, EMP, sessionId, frames(3));
    await expect(service.completeSession(TENANT, EMP, sessionId, frames(3))).rejects.toThrow(
      BadRequestException,
    );
  });

  it('completeSession: frame kosong/tanpa data → ditolak', async () => {
    const { service } = await build({ FACE_PROVIDER: 'mock' });
    const { sessionId } = await service.startSession(TENANT, EMP, 'ENROLL');
    await expect(
      service.completeSession(TENANT, EMP, sessionId, [{ data: '' }]),
    ).rejects.toThrow(BadRequestException);
  });
});
