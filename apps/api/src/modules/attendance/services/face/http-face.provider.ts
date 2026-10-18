import { FaceAssessment, FaceProvider, FaceProviderError, FaceProviderRequest } from './face-provider';

const HTTP_TIMEOUT_MS = 15_000;

interface HttpVendorConfig {
  baseUrl: string;
  apiKey: string;
  /** Header auth (default Authorization + "Bearer "). */
  authHeaderName: string;
  authScheme: string;
  /** Path relatif untuk endpoint liveness (default /liveness). */
  livenessPath: string;
  /** Ambang skor minimum yang dianggap live (dipakai bila vendor tak memutuskan). */
  minScore: number;
  embeddingDim: number;
}

/**
 * Provider vendor liveness REST generik. Mengirim rangkaian frame (base64) ke
 * endpoint vendor dan memetakan respons ke `FaceAssessment`. Bentuk respons
 * vendor yang diharapkan (field nama dapat dioverride via config bila perlu):
 *
 *   { "live": true, "score": 0.97, "embedding": [ ...floats ] }
 *
 * Aman: mewajibkan HTTPS, timeout, dan tidak pernah melempar untuk respons
 * vendor yang menolak — mengembalikan `{live:false,...}` agar pipeline mencatat
 * FAILED. Hanya melempar untuk kegagalan transport/konfigurasi.
 */
export class HttpFaceProvider implements FaceProvider {
  readonly name = 'http-vendor';

  constructor(private readonly cfg: HttpVendorConfig) {}

  get configured(): boolean {
    return Boolean(this.cfg.baseUrl && this.cfg.apiKey);
  }

  async assess(req: FaceProviderRequest): Promise<FaceAssessment> {
    const frames = (req.frames ?? []).map((f) => ({
      image: this.strip(f.data),
      at: f.at,
    }));
    const url = `${this.cfg.baseUrl.replace(/\/$/, '')}${this.cfg.livenessPath}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      [this.cfg.authHeaderName]: `${this.cfg.authScheme}${this.cfg.apiKey}`,
    };
    let payload: any;
    try {
      payload = await this.postJson(
        url,
        { tenantId: req.tenantId, employeeId: req.employeeId, purpose: req.purpose, frames },
        headers,
      );
    } catch (err) {
      // Kegagalan transport/konfigurasi → jatuh kembali ke tidak-live, JANGAN
      // mengizinkan absensi tanpa verdict server yang valid.
      return { live: false, score: 0, embedding: null, reason: (err as Error).message };
    }

    const score = this.num(payload?.score, payload?.confidence, payload?.livenessScore);
    const liveFlag =
      typeof payload?.live === 'boolean'
        ? payload.live
        : typeof payload?.isLive === 'boolean'
          ? payload.isLive
          : score >= this.cfg.minScore;
    const embedding = this.normalizeEmbedding(payload?.embedding ?? payload?.vector ?? null);
    return {
      live: liveFlag,
      score,
      embedding,
      reason: liveFlag ? undefined : (payload?.reason as string) ?? 'Vendor menilai bukan wajah hidup',
    };
  }

  private async postJson(url: string, body: unknown, headers: Record<string, string>): Promise<any> {
    if (!/^https:\/\//i.test(url)) {
      throw new FaceProviderError('Face vendor baseUrl must use https');
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new FaceProviderError(`Vendor HTTP ${res.status}`);
      const text = await res.text();
      return text ? JSON.parse(text) : {};
    } finally {
      clearTimeout(timer);
    }
  }

  private strip(data: string): string {
    const idx = data.indexOf('base64,');
    return idx >= 0 ? data.slice(idx + 7) : data;
  }

  private num(...vals: unknown[]): number {
    for (const v of vals) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return 0;
  }

  private normalizeEmbedding(raw: unknown): number[] | null {
    if (!Array.isArray(raw)) return null;
    if (raw.length !== this.cfg.embeddingDim) return null;
    if (!raw.every((n) => Number.isFinite(Number(n)))) return null;
    const vec = raw.map((n) => Number(n));
    const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
    if (norm < 1e-6) return null;
    return norm > 0 ? vec.map((v) => v / norm) : vec;
  }
}
