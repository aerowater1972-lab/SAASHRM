import { ConfigService } from '@nestjs/config';
import { FaceProvider } from './face-provider';
import { MockFaceProvider } from './mock-face.provider';
import { LocalFaceProvider } from './local-face.provider';
import { HttpFaceProvider } from './http-face.provider';

/**
 * Factory provider wajah server-side. Memilih implementasi dari env
 * `FACE_PROVIDER`:
 *   - `local` (default): LocalFaceProvider heuristik tanpa vendor — menolak
 *      frame identik/variansi nol (anti photo-spoof dasar). Paritas Talenta:
 *      "berjalan otomatis pada proses live attendance" tanpa setup khusus.
 *   - `mock`: MockFaceProvider (dev/test deterministik).
 *   - `http`: HttpFaceProvider (vendor REST nyata, butuh kredensial).
 *   - `off`: pipeline server-side NONAKTIF → perilaku lama (client).
 *
 * Dipasang sebagai provider Nest dengan token `FACE_PROVIDER` agar konsumen
 * (FacePipelineService) menerima implementasi yang benar tanpa tahu detailnya.
 */
export const FACE_PROVIDER_TOKEN = 'FACE_PROVIDER';

export function createFaceProvider(config: ConfigService): FaceProvider {
  const kind = String(config.get('FACE_PROVIDER', 'local')).toLowerCase();
  const embeddingDim = Number(config.get('FACE_EMBEDDING_DIM', 128));
  const minScore = Number(config.get('FACE_LIVENESS_MIN_SCORE', 0.7));
  const minFrames = Number(config.get('FACE_LIVENESS_MIN_FRAMES', 3));

  if (kind === 'mock') {
    return new MockFaceProvider(embeddingDim, minFrames, minScore);
  }
  if (kind === 'http') {
    return new HttpFaceProvider({
      baseUrl: String(config.get('FACE_VENDOR_URL', '')),
      apiKey: String(config.get('FACE_VENDOR_API_KEY', '')),
      authHeaderName: String(config.get('FACE_VENDOR_AUTH_HEADER', 'Authorization')),
      authScheme: String(config.get('FACE_VENDOR_AUTH_SCHEME', 'Bearer ')),
      livenessPath: String(config.get('FACE_VENDOR_LIVENESS_PATH', '/liveness')),
      minScore,
      embeddingDim,
    });
  }
  if (kind === 'off') {
    // 'off' → kembalikan provider mock non-aktif (pipeline akan dilewati).
    return new MockFaceProvider(embeddingDim, minFrames, minScore);
  }
  // default 'local' — heuristik tanpa kredensial, fail-closed.
  return new LocalFaceProvider(embeddingDim, minFrames, minScore);
}
