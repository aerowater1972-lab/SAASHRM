import {
  DeviceAdapter,
  DevicePushRequest,
  DevicePushResponse,
  NormalizedPunch,
  ApplyResult,
  DeviceVendor,
} from './device-adapter';

/**
 * Adaptor Hikvision (mesin akses kontrol/absensi DS-K1T series).
 * Hikvision tidak memakai ADMS; mesin dikonfigurasi "HTTP Notify / Server
 * Push" untuk mengirim event akses (ISAPI EventNotificationAlert) sebagai
 * POST XML atau JSON ke URL server. Kami menerima dua bentuk payload:
 *  1. XML  <EventNotificationAlert>… (majorType/minorType/time/employeeNoString)
 *  2. JSON gaya hasil /ISAPI/AccessControl/AcsEvent (AcsEvent.InfoList[]) —
 *     dipakai bila ada gateway/relay yang merelay hasil pencarian event.
 * Event akses Hikvision tidak membedakan in/out; arah diambil dari query
 * ?direction=out (konfigurasi URL terpisah per pintu) — default 'in'.
 * major/minor selain "auth success" (5/1) diabaikan agar tidak membuat
 * record palsu dari event door-forced/denied.
 */
export class HikvisionAdapter implements DeviceAdapter {
  readonly vendor = DeviceVendor.HIKVISION;

  isHandshake(push: DevicePushRequest): boolean {
    // Hikvision tidak punya handshake; body kosong = keep-alive / uji koneksi.
    return !push.bodyText.trim();
  }

  buildHandshake(sn: string): DevicePushResponse {
    return {
      httpStatus: 200,
      contentType: 'application/xml; charset=utf-8',
      body: `<?xml version="1.0" encoding="UTF-8"?><ServerInfo><deviceID>${escapeXml(sn)}</deviceID><status>OK</status></ServerInfo>`,
    };
  }

  parsePush(push: DevicePushRequest): NormalizedPunch[] {
    const body = push.bodyText.trim();
    if (!body) return [];
    const direction = push.query.direction === 'out' ? 'out' : 'in';
    if (body.startsWith('{')) return this.parseJsonEvents(body, direction);
    return this.parseXmlEvents(body, direction);
  }

  /** JSON: { AcsEvent: { InfoList: [ { time, employeeNoString, major, minor } ] } }. */
  private parseJsonEvents(body: string, direction: 'in' | 'out'): NormalizedPunch[] {
    let parsed: any;
    try {
      parsed = JSON.parse(body);
    } catch {
      return [];
    }
    const list: any[] = parsed?.AcsEvent?.InfoList ?? parsed?.infoList ?? [];
    const punches: NormalizedPunch[] = [];
    for (const item of list) {
      // major=5 minor=1 = authentication success; bila tidak ada → terima.
      if (item?.major !== undefined && Number(item.major) === 5 && item?.minor !== undefined && Number(item.minor) !== 1) {
        continue;
      }
      const pin = String(item?.employeeNoString ?? item?.employeeNo ?? item?.cardNo ?? '').trim();
      const ts = Date.parse(String(item?.time ?? ''));
      if (!pin || !Number.isFinite(ts)) continue;
      punches.push({ devicePin: pin, ts, direction });
    }
    return punches;
  }

  /** XML: <EventNotificationAlert>…<majorType>5</majorType><time>…</time>… */
  private parseXmlEvents(body: string, direction: 'in' | 'out'): NormalizedPunch[] {
    const major = this.xmlTag(body, 'majorType') ?? this.xmlTag(body, 'major');
    const minor = this.xmlTag(body, 'minorType') ?? this.xmlTag(body, 'minor');
    if (major !== null && minor !== null && !(major === '5' && minor === '1')) {
      return []; // bukan event autentikasi sukses
    }
    const pin = (
      this.xmlTag(body, 'employeeNoString') ??
      this.xmlTag(body, 'employeeNo') ??
      this.xmlTag(body, 'cardNo') ??
      ''
    ).trim();
    const time = this.xmlTag(body, 'time');
    const ts = time ? Date.parse(time) : NaN;
    if (!pin || !Number.isFinite(ts)) return [];
    return [{ devicePin: pin, ts, direction }];
  }

  /** Ambil isi tag XML sederhana (sekali, tanpa dependency parser eksternal). */
  private xmlTag(xml: string, tag: string): string | null {
    const m = xml.match(new RegExp(`<${tag}>\\s*([^<]*)\\s*</${tag}>`));
    return m ? m[1] : null;
  }

  buildPushResponse(
    push: DevicePushRequest,
    _punches: NormalizedPunch[],
    _results: ApplyResult[],
  ): DevicePushResponse {
    const wantsXml = !push.bodyText.trim().startsWith('{');
    if (wantsXml) {
      return {
        httpStatus: 200,
        contentType: 'application/xml; charset=utf-8',
        body: '<?xml version="1.0" encoding="UTF-8"?><responseStatusValue>OK</responseStatusValue>',
      };
    }
    return {
      httpStatus: 200,
      contentType: 'application/json',
      body: JSON.stringify({ statusCode: 1, statusString: 'OK', subStatusCode: 'ok' }),
    };
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
