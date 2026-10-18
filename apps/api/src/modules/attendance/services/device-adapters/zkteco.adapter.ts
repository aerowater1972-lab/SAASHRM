import {
  DeviceAdapter,
  DevicePushRequest,
  DevicePushResponse,
  NormalizedPunch,
  ApplyResult,
  DeviceVendor,
} from './device-adapter';

/**
 * Adaptor ZKTeco Push Protocol (ADMS/WDMS "HTTPPUSH"):
 *  - Handshake:  GET  /cdata?SN=<sn>&options=all&pushcommkey=<key>
 *                → balasan "GET OPTION FROM: <sn>" + baris konfigurasi.
 *  - Data:       POST /cdata?SN=<sn>&table=ATTLOG&Stamp=<n>
 *                body baris tab-separated: PIN \t TIME \t STATUS \t VERIFY \t RESERVED
 *                → balasan "OK <jumlah baris>".
 *  - Perintah:   GET /getrequest → "OK" (tidak ada antrean perintah di server ini).
 *  - Hasil cmd:  POST /devicecmd → "OK".
 * Referensi: protokol push resmi ZKTeco (iclock/cdata) yang juga dipakai
 * firmware Solution dan sebagian besar mesin Fingerspot (ADMS-kompatibel).
 */
export class ZktecoAdapter implements DeviceAdapter {
  readonly vendor: DeviceVendor = DeviceVendor.ZKTECO;

  isHandshake(push: DevicePushRequest): boolean {
    const m = push.method.toUpperCase();
    const table = push.query.table;
    if (m === 'GET') return true; // GET cdata = init/handshake (options=all)
    // POST tanpa table atau tanpa body = init (sebagian firmware).
    return !table || (!table.trim() && !push.bodyText.trim());
  }

  buildHandshake(sn: string): DevicePushResponse {
    // Konfigurasi standar: realtime push, enkripsi OFF (server membaca teks
    // polos), TransInterval 1 detik, zona mesin dipakai apa adanya.
    const body =
      [
        `GET OPTION FROM: ${sn}`,
        'ATTLOGStamp=None',
        'ErrorDelay=30',
        'Delay=10',
        'TransTimes=00:00;12:00;14:00;16:00;18:00',
        'TransInterval=1',
        'TransFlag=TransData AttLog OpLog EnrollUser ChgUser',
        'Realtime=1',
        'Encrypt=None',
        'TimeZone=0',
      ].join('\r\n') + '\r\n';
    return { httpStatus: 200, contentType: 'text/plain; charset=utf-8', body };
  }

  parsePush(push: DevicePushRequest): NormalizedPunch[] {
    const table = (push.query.table ?? '').toUpperCase();
    if (table && table !== 'ATTLOG') return []; // tabel lain (OPERLOG dkk) diabaikan
    const punches: NormalizedPunch[] = [];
    for (const rawLine of push.bodyText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const punch = this.parseAttLogLine(line);
      if (punch) punches.push(punch);
    }
    return punches;
  }

  /**
   * Satu baris ATTLOG: `PIN \t TIME \t STATUS \t VERIFY \t RESERVED`.
   * STATUS dipetakan: 0/3/4 (check-in, break-in, OT-in) → in;
   * 1/2/5 (check-out, break-out, OT-out) → out; selain itu → in.
   */
  protected parseAttLogLine(line: string): NormalizedPunch | null {
    const cols = line.split('\t');
    if (cols.length < 2) return null; // bukan baris ATTLOG valid
    const devicePin = cols[0].trim();
    const ts = parseZkTimestamp(cols[1].trim());
    if (!devicePin || ts === null) return null;
    const status = parseInt(cols[2], 10);
    const reserved = (cols[4] ?? '').trim();
    // Field terakhir kadang berisi nama file foto bila mode AttPhoto aktif.
    const photo = /\.(jpg|jpeg|bmp|png)$/i.test(reserved) ? reserved : undefined;
    return { devicePin, ts, direction: zkStatusToDirection(status), photo };
  }

  buildPushResponse(
    _push: DevicePushRequest,
    punches: NormalizedPunch[],
    _results: ApplyResult[],
  ): DevicePushResponse {
    // Firmware mengharap "OK <n>" (n = jumlah baris diterima) untuk advance Stamp.
    return {
      httpStatus: 200,
      contentType: 'text/plain; charset=utf-8',
      body: `OK ${punches.length}\r\n`,
    };
  }
}

/** "YYYY-MM-DD HH:MM:SS" (atau "YY-MM-DD ...") → epoch millis; null bila gagal. */
export function parseZkTimestamp(value: string): number | null {
  const m = value.match(/^(\d{2,4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (!m) return null;
  let year = parseInt(m[1], 10);
  if (m[1].length === 2) year += year >= 70 ? 1900 : 2000; // dua digit tahun
  const d = new Date(
    year,
    parseInt(m[2], 10) - 1,
    parseInt(m[3], 10),
    parseInt(m[4], 10),
    parseInt(m[5], 10),
    parseInt(m[6] ?? '0', 10),
  );
  const ts = d.getTime();
  return Number.isFinite(ts) ? ts : null;
}

/** Status ATTLOG → arah; default 'in' (aman: replay-guard tetap mencegah ganda). */
export function zkStatusToDirection(status: number): 'in' | 'out' {
  switch (status) {
    case 1: // check-out
    case 2: // break-out
    case 5: // OT-out
      return 'out';
    default:
      return 'in';
  }
}
