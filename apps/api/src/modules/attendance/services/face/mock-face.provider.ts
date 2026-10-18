import { createHash } from 'crypto';
import { FaceAssessment, FaceProvider, FaceProviderRequest } from './face-provider';

/**
 * Provider deterministik untuk dev/test: menurunkan embedding stabil dari hash
 * frame dan menilai "live" bila jumlah frame memenuhi minimum. BUKAN untuk
 * produksi (tidak ada analisis anti-spoof nyata) — hanya agar pipeline dapat
 * diuji tanpa kredensial vendor. Pilih lewat `FACE_PROVIDER=mock`.
 */
export class MockFaceProvider implements FaceProvider {
  readonly name = 'mock';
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
    // Embedding deterministik dari gabungan hash semua frame → stabil untuk
    // enroll lalu verify pada frame yang sama dalam test.
    const digest = createHash('sha256')
      .update(frames.map((f) => this.strip(f.data)).join('|'))
      .digest();
    const embedding = this.deriveEmbedding(digest);
    return { live: true, score: this.minScore, embedding };
  }

  private strip(data: string): string {
    const idx = data.indexOf('base64,');
    return idx >= 0 ? data.slice(idx + 7) : data;
  }

  private deriveEmbedding(digest: Buffer): number[] {
    const vec: number[] = [];
    for (let i = 0; i < this.embeddingDim; i++) {
      // Petakan byte digest (diulang) ke rentang [-1,1] secara deterministik.
      const b = digest[i % digest.length];
      vec.push(((b % 256) / 255) * 2 - 1);
    }
    // L2-normalize agar konsisten dengan validasi embedding ketat di server.
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
    return norm > 0 ? vec.map((v) => v / norm) : vec;
  }
}
