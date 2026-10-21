import { createHash } from 'crypto';
import { FaceAssessment, FaceProvider, FaceProviderRequest } from './face-provider';

/**
 * Provider heuristik LOKAL (tanpa vendor eksternal).
 *
 * Paritas Talenta Liveness Validation: "menganalisis keaslian wajah secara
 * real-time ... analisis gerakan, pencahayaan, dan karakteristik wajah".
 * Tanpa SDK biometrik native, server tetap bisa menolak spoof paling umum —
 * foto/replay yang diunggah sebagai frame IDENTIK berulang — dengan cara:
 *   1. Menolak bila semua frame byte-identik (foto statis diulang).
 *   2. Menolak bila variansi antar-frame terlalu rendah (rekaman beku).
 *   3. Menolak bila ukuran total payload terlalu kecil (placeholder/1px).
 *
 * Fail-closed: bila ragu → `{ live:false }` agar pipeline mencatat FAILED dan
 * clock-in FACE ditolak. BUKAN pengganti vendor AI liveness untuk produksi
 * sensitivitas tinggi — gunakan `FACE_PROVIDER=http` bila tersedia.
 */
export class LocalFaceProvider implements FaceProvider {
  readonly name = 'local-heuristic';
  readonly configured = true;

  constructor(
    private readonly embeddingDim: number,
    private readonly minFrames: number,
    private readonly minScore: number,
  ) {}

  async assess(req: FaceProviderRequest): Promise<FaceAssessment> {
    const frames = req.frames ?? [];
    if (frames.length < this.minFrames) {
      return {
        live: false,
        score: 0,
        embedding: null,
        reason: `Butuh minimal ${this.minFrames} frame (diterima ${frames.length})`,
      };
    }
    const bodies = frames.map((f) => this.strip(f.data));
    for (const b of bodies) {
      if (!b || b.length < 64) {
        return {
          live: false,
          score: 0,
          embedding: null,
          reason: 'Frame wajah tidak valid/kosong — ulangi pengambilan wajah',
        };
      }
    }
    // 1. Semua frame identik → foto statis yang diulang (photo-spoof).
    const distinct = new Set(bodies.map((b) => this.fingerprint(b)));
    if (distinct.size < 2) {
      return {
        live: false,
        score: 0,
        embedding: null,
        reason:
          'Frame identik terdeteksi — gunakan wajah asli bergerak (bukan foto), lalu ulangi',
      };
    }
    // 2. Variansi antar-frame terlalu rendah → rekaman beku / replay.
    const variance = this.crossVariance(bodies);
    if (variance < 0.002) {
      return {
        live: false,
        score: 0,
        embedding: null,
        reason:
          'Tidak ada gerakan terdeteksi antar frame — gerakkan kepala/kedipkan mata saat verifikasi',
      };
    }
    const digest = createHash('sha256').update(bodies.join('|')).digest();
    return { live: true, score: this.minScore, embedding: this.deriveEmbedding(digest) };
  }

  private strip(data: string): string {
    const idx = data.indexOf('base64,');
    return idx >= 0 ? data.slice(idx + 7) : data;
  }

  /** Fingerprint kasar: hash 8 blok sampling agar perbandingan cepat. */
  private fingerprint(b64: string): string {
    const h = createHash('sha256');
    const step = Math.max(1, Math.floor(b64.length / 8));
    for (let i = 0; i < b64.length; i += step) h.update(b64.slice(i, i + 64));
    return h.digest('hex');
  }

  /**
   * Variansi silang antar frame: rata-rata jarak Hamming ternormalisasi dari
   * digest blok sampling. Frame hidup (gerakan/pencahayaan berubah) → > 0;
   * frame duplikat/nyaris sama → ≈ 0.
   */
  private crossVariance(bodies: string[]): number {
    const sigs = bodies.map((b) => this.signature(b));
    let total = 0;
    let pairs = 0;
    for (let i = 0; i < sigs.length; i++) {
      for (let j = i + 1; j < sigs.length; j++) {
        total += this.hamming(sigs[i], sigs[j]) / sigs[i].length;
        pairs++;
      }
    }
    return pairs === 0 ? 0 : total / pairs;
  }

  private signature(b64: string): number[] {
    const sig: number[] = [];
    const step = Math.max(1, Math.floor(b64.length / 64));
    for (let i = 0; i < b64.length && sig.length < 64; i += step) {
      sig.push(b64.charCodeAt(i) % 2);
    }
    while (sig.length < 64) sig.push(0);
    return sig;
  }

  private hamming(a: number[], b: number[]): number {
    let d = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
    return d;
  }

  private deriveEmbedding(digest: Buffer): number[] {
    const vec: number[] = [];
    for (let i = 0; i < this.embeddingDim; i++) {
      const b = digest[i % digest.length];
      vec.push(((b % 256) / 255) * 2 - 1);
    }
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
    return norm > 0 ? vec.map((v) => v / norm) : vec;
  }
}
