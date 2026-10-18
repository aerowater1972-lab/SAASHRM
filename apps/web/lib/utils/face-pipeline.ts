import {
  getFacePipelineStatus,
  startFaceSession,
  completeFaceSession,
  type FacePurpose,
} from '@/lib/api/biometric';

/**
 * Helper pipeline wajah SERVER-SIDE (P0 batch 2) untuk web.
 *
 * Menangkap rangkaian frame dari elemen <video>, mengunggahnya ke server, dan
 * menukarnya menjadi token liveness server-verified. Server (bukan klien) yang
 * menilai liveness + mengekstrak embedding — menutup "enroll tanpa liveness"
 * dan "embedding palsu".
 *
 * Hanya aktif bila `FACE_PROVIDER != off` di server (dicek via status endpoint).
 * Bila nonaktif, pemanggil seharusnya jatuh kembali ke alur liveness client.
 */
export interface ServerPipelineResult {
  livenessToken: string;
  /** true bila server menghasilkan embedding (klien tak perlu kirim vektor). */
  serverEmbedding: boolean;
  expiresAt?: string;
  score: number;
}

/** Cek apakah pipeline server-side aktif (cache singkat per panggilan). */
export async function isFacePipelineEnabled(): Promise<boolean> {
  try {
    const status = await getFacePipelineStatus();
    return status.enabled;
  } catch {
    return false;
  }
}

/** Tangkap satu frame JPEG base64 (tanpa prefix data-URL) dari video. */
export function grabFrame(video: HTMLVideoElement, quality = 0.7): string {
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth || 480;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const idx = dataUrl.indexOf('base64,');
  return idx >= 0 ? dataUrl.slice(idx + 7) : dataUrl;
}

/** Tunggu `ms` milidetik (antar frame agar ada variasi temporal). */
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Jalankan pipeline penuh: mulai sesi → tangkap frame sejumlah `minFrames`
 * (ditentukan server) berjarak `gapMs` → unggah untuk verifikasi. Melempar Error
 * dengan pesan ramah pengguna bila liveness gagal (mis. "bukan wajah hidup").
 */
export async function runServerFacePipeline(
  video: HTMLVideoElement,
  purpose: FacePurpose,
  opts: { gapMs?: number } = {},
): Promise<ServerPipelineResult> {
  const gapMs = opts.gapMs ?? 350;

  const session = await startFaceSession(purpose);
  const frames: Array<{ data: string; at?: number }> = [];
  for (let i = 0; i < session.minFrames; i++) {
    const data = grabFrame(video);
    if (!data) throw new Error('Gagal menangkap frame dari kamera');
    frames.push({ data, at: Date.now() });
    if (i < session.minFrames - 1) await wait(gapMs);
  }

  const res = await completeFaceSession({ sessionId: session.sessionId, frames });
  if (!res.live || !res.livenessToken) {
    throw new Error(res.reason ?? 'Verifikasi liveness gagal — coba lagi dengan pencahayaan cukup');
  }
  return {
    livenessToken: res.livenessToken,
    serverEmbedding: Boolean(res.serverEmbedding),
    expiresAt: res.expiresAt,
    score: res.score,
  };
}
