import { describe, it, expect, vi, beforeAll, beforeEach, type Mock } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

// ——— Mock dependensi berat / berbahaya untuk jsdom ———
vi.mock('@/lib/utils/face-pipeline', () => ({
  isFacePipelineEnabled: vi.fn(),
  grabFrame: vi.fn(() => 'QUJD'),
  runServerFacePipeline: vi.fn(),
}));
vi.mock('@/lib/utils/face-embedding', () => ({
  ensureFaceModels: vi.fn(),
  extractFaceEmbedding: vi.fn(),
}));
vi.mock('@/lib/api/biometric', () => ({
  createLivenessChallenge: vi.fn(),
  verifyLiveness: vi.fn(),
}));
// Mock wrapper dialog (melewati Radix: setup global tidak mengekspor Root/Portal).
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ open, children }: { open?: boolean; children: React.ReactNode }) =>
    open ? <>{children}</> : null,
  DialogContent: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  DialogHeader: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  DialogTitle: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  DialogDescription: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

import { FaceCapture } from './face-capture';
import { isFacePipelineEnabled, runServerFacePipeline } from '@/lib/utils/face-pipeline';
import { ensureFaceModels, extractFaceEmbedding } from '@/lib/utils/face-embedding';
import { createLivenessChallenge, verifyLiveness } from '@/lib/api/biometric';

const SERVER_TOKEN = 'srv-token-1';
const pipelineOk = () => ({
  livenessToken: SERVER_TOKEN,
  serverEmbedding: true,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  score: 0.99,
});

describe('FaceCapture — wiring pipeline server-side (P0 batch 2)', () => {
  beforeAll(() => {
    // Video "siap" di jsdom (tanpa stream nyata).
    Object.defineProperty(HTMLVideoElement.prototype, 'readyState', {
      configurable: true,
      get: () => 4,
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
      configurable: true,
      get: () => 480,
    });
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
      configurable: true,
      get: () => 480,
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn().mockResolvedValue(undefined),
    });
    Object.defineProperty(window.navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: vi.fn() }],
        }),
      },
    });
    // Canvas: jsdom tanpa paket `canvas` → getContext null / toDataURL lempar error.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as any);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/jpeg;base64,UEhP',
    );
  });

  beforeEach(() => {
    vi.clearAllMocks();
    (ensureFaceModels as Mock).mockResolvedValue(true);
    (extractFaceEmbedding as Mock).mockResolvedValue({
      ok: true,
      embedding: new Array(128).fill(0.1),
    });
    (isFacePipelineEnabled as Mock).mockResolvedValue(false);
    (createLivenessChallenge as Mock).mockResolvedValue({
      challengeId: 'ch-1',
      actions: ['BLINK', 'TURN_HEAD'],
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    (runServerFacePipeline as Mock).mockResolvedValue(pipelineOk());
  });

  it('mode server: menjalankan pipeline, token diteruskan ke onCapture', async () => {
    (isFacePipelineEnabled as Mock).mockResolvedValue(true);
    const onCapture = vi.fn();

    render(
      <FaceCapture
        open
        onOpenChange={vi.fn()}
        onCapture={onCapture}
        requireLiveness
        facePurpose="ENROLL"
      />,
    );

    // Liveness server selesai → tombol capture terbuka.
    await screen.findByText(/Liveness selesai/);
    expect(runServerFacePipeline).toHaveBeenCalledTimes(1);
    expect(runServerFacePipeline).toHaveBeenCalledWith(expect.anything(), 'ENROLL');
    // Gesture challenge client TIDAK dipakai di mode server.
    expect(createLivenessChallenge).not.toHaveBeenCalled();

    const captureBtn = screen.getByRole('button', { name: /Ambil Foto/ });
    expect(captureBtn).toBeEnabled();
    fireEvent.click(captureBtn);

    await waitFor(() => expect(extractFaceEmbedding).toHaveBeenCalled());
    const confirmBtn = await screen.findByRole('button', { name: /Gunakan/ });
    fireEvent.click(confirmBtn);

    expect(onCapture).toHaveBeenCalledWith(
      expect.objectContaining({
        livenessToken: SERVER_TOKEN,
        embedding: expect.any(Array),
        photo: expect.any(String),
      }),
    );
  });

  it('mode server: gagal → tombol Coba lagi; percobaan ulang sukses', async () => {
    (isFacePipelineEnabled as Mock).mockResolvedValue(true);
    (runServerFacePipeline as Mock)
      .mockRejectedValueOnce(new Error('Bukan wajah hidup'))
      .mockResolvedValueOnce(pipelineOk());

    render(
      <FaceCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} requireLiveness />,
    );

    // Gagal → pesan + tombol retry muncul; capture tetap terkunci (tanpa token).
    await screen.findByText(/Bukan wajah hidup/);
    fireEvent.click(screen.getByRole('button', { name: /Coba lagi/ }));
    expect(screen.getByRole('button', { name: /Ambil Foto/ })).toBeDisabled();

    await screen.findByText(/Liveness selesai/);
    expect(runServerFacePipeline).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: /Ambil Foto/ })).toBeEnabled();
  });

  it('mode client (FACE_PROVIDER=off): challenge legacy, pipeline tidak dipanggil', async () => {
    render(
      <FaceCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} requireLiveness />,
    );

    // Challenge client dimuat & instruksi gesture tampil.
    await screen.findByText(/Langkah 1\/2/);
    expect(createLivenessChallenge).toHaveBeenCalledTimes(1);
    expect(runServerFacePipeline).not.toHaveBeenCalled();
    // Tanpa token liveness → capture terkunci.
    expect(screen.getByRole('button', { name: /Ambil Foto/ })).toBeDisabled();
    expect(verifyLiveness).not.toHaveBeenCalled();
  });

  it('tanpa requireLiveness: pipeline & challenge tidak dijalankan', async () => {
    render(<FaceCapture open onOpenChange={vi.fn()} onCapture={vi.fn()} />);
    await waitFor(() => expect(ensureFaceModels).not.toHaveBeenCalled());
    expect(isFacePipelineEnabled).not.toHaveBeenCalled();
    expect(createLivenessChallenge).not.toHaveBeenCalled();
    expect(runServerFacePipeline).not.toHaveBeenCalled();
    // Capture langsung terbuka.
    expect(screen.getByRole('button', { name: /Ambil Foto/ })).toBeEnabled();
  });
});