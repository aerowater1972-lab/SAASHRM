import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock layer API biometric agar tidak ada HTTP nyata.
vi.mock('@/lib/api/biometric', () => ({
  getFacePipelineStatus: vi.fn(),
  startFaceSession: vi.fn(),
  completeFaceSession: vi.fn(),
}));

import {
  getFacePipelineStatus,
  startFaceSession,
  completeFaceSession,
} from '@/lib/api/biometric';
import {
  isFacePipelineEnabled,
  grabFrame,
  runServerFacePipeline,
} from './face-pipeline';

const mockVideo = () =>
  ({ videoWidth: 320, videoHeight: 240 }) as unknown as HTMLVideoElement;

describe('face-pipeline (server-side, P0 batch 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('isFacePipelineEnabled', () => {
    it('true bila server melaporkan enabled', async () => {
      (getFacePipelineStatus as any).mockResolvedValue({ enabled: true, provider: 'http' });
      await expect(isFacePipelineEnabled()).resolves.toBe(true);
    });

    it('false bila server nonaktif / error (fallback ke alur client)', async () => {
      (getFacePipelineStatus as any).mockResolvedValue({ enabled: false, provider: 'off' });
      await expect(isFacePipelineEnabled()).resolves.toBe(false);
      (getFacePipelineStatus as any).mockRejectedValue(new Error('network'));
      await expect(isFacePipelineEnabled()).resolves.toBe(false);
    });
  });

  describe('grabFrame', () => {
    it('mengembalikan base64 polos (tanpa prefix data-URL)', () => {
      const toDataURL = vi.fn(() => 'data:image/jpeg;base64,QUJD');
      const drawImage = vi.fn();
      const getContext = vi.fn(() => ({ drawImage }));
      const createElement = vi
        .spyOn(document, 'createElement')
        .mockReturnValue({ width: 0, height: 0, toDataURL, getContext } as any);
      const out = grabFrame(mockVideo());
      expect(out).toBe('QUJD');
      expect(drawImage).toHaveBeenCalled();
      createElement.mockRestore();
    });
  });

  describe('runServerFacePipeline', () => {
    it('menangkap minFrames frame lalu menukar token server-verified', async () => {
      (startFaceSession as any).mockResolvedValue({
        sessionId: 's-1',
        minFrames: 3,
        maxFrames: 30,
        provider: 'http',
        expiresAt: new Date().toISOString(),
      });
      (completeFaceSession as any).mockResolvedValue({
        sessionId: 's-1',
        live: true,
        score: 0.95,
        livenessToken: 'server.token',
        serverEmbedding: true,
        expiresAt: new Date().toISOString(),
      });
      const toDataURL = vi.fn(() => 'data:image/jpeg;base64,QUJD');
      const getContext = vi.fn(() => ({ drawImage: vi.fn() }));
      const createElement = vi
        .spyOn(document, 'createElement')
        .mockReturnValue({ width: 0, height: 0, toDataURL, getContext } as any);

      const res = await runServerFacePipeline(mockVideo(), 'ENROLL', { gapMs: 0 });
      expect(res.livenessToken).toBe('server.token');
      expect(res.serverEmbedding).toBe(true);
      // 3 frame dikirim (minFrames dari server).
      const sent = (completeFaceSession as any).mock.calls[0][0];
      expect(sent.sessionId).toBe('s-1');
      expect(sent.frames).toHaveLength(3);
      expect(sent.frames[0].data).toBe('QUJD');
      createElement.mockRestore();
    });

    it('melempar Error ramah bila liveness gagal (bukan wajah hidup)', async () => {
      (startFaceSession as any).mockResolvedValue({
        sessionId: 's-2',
        minFrames: 3,
        provider: 'http',
        expiresAt: new Date().toISOString(),
      });
      (completeFaceSession as any).mockResolvedValue({
        sessionId: 's-2',
        live: false,
        score: 0.1,
        reason: 'Bukan wajah hidup',
      });
      const toDataURL = vi.fn(() => 'data:image/jpeg;base64,QUJD');
      const getContext = vi.fn(() => ({ drawImage: vi.fn() }));
      const createElement = vi
        .spyOn(document, 'createElement')
        .mockReturnValue({ width: 0, height: 0, toDataURL, getContext } as any);

      await expect(
        runServerFacePipeline(mockVideo(), 'CLOCK_IN', { gapMs: 0 }),
      ).rejects.toThrow('Bukan wajah hidup');
      createElement.mockRestore();
    });
  });
});
