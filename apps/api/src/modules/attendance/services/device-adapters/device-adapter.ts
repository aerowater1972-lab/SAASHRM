/**
 * Adaptor universal mesin absensi: interface bersama untuk memetakan payload
 * push mentah tiap merek (ZKTeco ADMS, Hikvision ISAPI notify, Solution ADMS,
 * Fingerspot iFingers/ZK-firmware) menjadi bentuk normal `NormalizedPunch`
 * yang diproses pipeline attendance satu kali (idempoten, anti-replay).
 */

/** Merek mesin absensi yang didukung (selaras dengan enum Prisma DeviceVendor). */
export enum DeviceVendor {
  ZKTECO = 'ZKTECO',
  HIKVISION = 'HIKVISION',
  SOLUTION = 'SOLUTION',
  FINGERSPOT = 'FINGERSPOT',
}

/** Semua merek yang punya adaptor (di luar GENERIC mesin generik/HMAC). */
export const SUPPORTED_DEVICE_VENDORS: string[] = Object.values(DeviceVendor);

/** Request push mentah dari mesin — dikumpulkan controller dari req/rawBody. */
export interface DevicePushRequest {
  /** Serial number / device code mesin (SN pada URL ADMS, MAC pada Hikvision). */
  sn: string;
  /** HTTP method asli (GET untuk handshake ADMS, POST untuk data). */
  method: string;
  /** Query string (SN, table, Stamp, pushcommkey, direction, ...). */
  query: Record<string, string | undefined>;
  /** Headers HTTP (user-agent, x-comm-key, content-type, ...). */
  headers: Record<string, string | undefined>;
  /** Body sebagai teks (ATTLOG tab-separated / XML / JSON tergantung merek). */
  bodyText: string;
}

/** Satu pukulan absensi yang sudah dinormalisasi. */
export interface NormalizedPunch {
  /** PIN/UserNo mesin — dipetakan ke karyawan via credential FINGERPRINT. */
  devicePin: string;
  /** Timestamp epoch millis hasil parse waktu mesin. */
  ts: number;
  direction: 'in' | 'out';
  /** Nama berkas foto mesin (bila ada, mis. field RESERVED ATTLOG). */
  photo?: string;
}

/** Hasil pemrosesan per item oleh pipeline attendance (untuk balasan vendor). */
export interface ApplyResult {
  index: number;
  ok: boolean;
  employeeId?: string;
  error?: string;
}

/** Balasan HTTP yang diharapkan firmware mesin. */
export interface DevicePushResponse {
  httpStatus: number;
  contentType: string;
  body: string;
}

export interface DeviceAdapter {
  readonly vendor: DeviceVendor;
  /** true bila request adalah handshake/init (bukan unggahan data). */
  isHandshake(push: DevicePushRequest): boolean;
  /** Balasan handshake — berisi konfigurasi agar mesin mulai push realtime. */
  buildHandshake(sn: string): DevicePushResponse;
  /** Parse body push menjadi daftar punch ternormalisasi. */
  parsePush(push: DevicePushRequest): NormalizedPunch[];
  /** Balasan setelah data diterima (mis. "OK <n>" gaya ZK, XML ack Hikvision). */
  buildPushResponse(
    push: DevicePushRequest,
    punches: NormalizedPunch[],
    results: ApplyResult[],
  ): DevicePushResponse;
}
