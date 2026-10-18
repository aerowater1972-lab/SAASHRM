import { NormalizedPunch } from './device-adapter';
import { DeviceVendor } from './device-adapter';
import { ZktecoAdapter, parseZkTimestamp, zkStatusToDirection } from './zkteco.adapter';

/**
 * Adaptor Solution (PT. Solusi Nusantara) — mesin absensi Solution dengan
 * fitur "ADMS Function" (menu WebServerIP/WebServerPort) mem-push data lewat
 * protokol HTTP ADMS yang sama dengan ZKTeco (iclock/cdata, http port 80),
 * sesuai dokumentasi resmi solution.co.id/adms.php.
 * Diferensiasi: sebagian firmware Solution memisahkan kolom dengan '|' atau
 * mengirim stamp bernilai; parser menoleransi keduanya.
 */
export class SolutionAdapter extends ZktecoAdapter {
  readonly vendor = DeviceVendor.SOLUTION;

  /** Fallback: kolom '|' (firmware lawas) diperlakukan sama seperti tab. */
  protected override parseAttLogLine(line: string): NormalizedPunch | null {
    const normalized = line.includes('\t') ? line : line.replace(/\|/g, '\t');
    const punch = super.parseAttLogLine(normalized);
    if (punch) return punch;
    // Fallback terakhir: "PIN,TIME,STATUS" koma (kasus dump manual).
    const cols = line.split(',');
    if (cols.length < 2) return null;
    const devicePin = cols[0].trim();
    const ts = parseZkTimestamp(cols[1].trim());
    if (!devicePin || ts === null) return null;
    return { devicePin, ts, direction: zkStatusToDirection(parseInt(cols[2] ?? '0', 10)) };
  }
}
