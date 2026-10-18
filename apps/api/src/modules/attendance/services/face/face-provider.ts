/**
 * Abstraksi provider liveness/embedding wajah untuk pipeline SERVER-SIDE
 * (P0 batch 2). Tujuannya: server tidak lagi mempercayai klaim liveness atau
 * embedding dari klien — server menjalankan provider sendiri terhadap frame
 * yang diunggah.
 *
 * Pola mengikuti `AccountingConnectorBase` (integrations): satu interface +
 * beberapa implementasi (mock untuk dev/test, http untuk vendor REST nyata),
 * dipilih lewat factory berbasis env `FACE_PROVIDER`.
 */

export type FacePurpose = 'ENROLL' | 'VERIFY' | 'CLOCK_IN' | 'CLOCK_OUT';

/** Satu frame wajah yang diunggah klien (base64 data-URL atau base64 polos). */
export interface FaceFrame {
  /** Base64 (tanpa prefix data-URL) atau data-URL lengkap. */
  data: string;
  /** Epoch ms saat frame ditangkap klien (opsional, untuk sanity timing). */
  at?: number;
}

export interface FaceAssessment {
  /** Provider menilai frame berasal dari wajah hidup (bukan foto/video/replay). */
  live: boolean;
  /** Skor keyakinan 0..1 (semakin tinggi semakin yakin live). */
  score: number;
  /**
   * Embedding wajah hasil ekstraksi SERVER (L2-normalized, panjang FACE_EMBEDDING_DIM).
   * Null bila provider tidak mengembalikan embedding (maka server jatuh kembali
   * ke embedding klien — hanya bila provider diizinkan demikian).
   */
  embedding: number[] | null;
  /** Alasan penolakan (untuk audit) bila live=false. */
  reason?: string;
}

export interface FaceProviderRequest {
  tenantId: string;
  employeeId: string;
  purpose: FacePurpose;
  frames: FaceFrame[];
}

export interface FaceProvider {
  /** Nama provider untuk audit (mis. "mock", "http-vendor"). */
  readonly name: string;
  /** Apakah provider terkonfigurasi (siap dipakai produksi). */
  readonly configured: boolean;
  /**
   * Menilai liveness + mengekstrak embedding dari rangkaian frame.
   * Implementasi TIDAK boleh melempar untuk frame tidak valid — kembalikan
   * `{ live:false, score:0, embedding:null, reason }` agar pipeline bisa
   * mencatat FAILED secara rapi.
   */
  assess(req: FaceProviderRequest): Promise<FaceAssessment>;
}

/** Konstanta error agar factory/consumer seragam. */
export class FaceProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FaceProviderError';
  }
}
