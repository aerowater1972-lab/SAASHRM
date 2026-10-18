import { BadRequestException } from '@nestjs/common';
import { DeviceVendor } from './device-adapter';
import { ZktecoAdapter, parseZkTimestamp, zkStatusToDirection } from './zkteco.adapter';
import { FingerspotAdapter } from './fingerspot.adapter';
import { SolutionAdapter } from './solution.adapter';
import { HikvisionAdapter } from './hikvision.adapter';
import { getDeviceAdapter } from './registry';

describe('Device adapters - parsing protokol per merek', () => {
  describe('util ZK', () => {
    it('parseZkTimestamp handles "YYYY-MM-DD HH:MM:SS"', () => {
      const ts = parseZkTimestamp('2026-10-14 08:01:02');
      expect(ts).toBe(new Date(2026, 9, 14, 8, 1, 2).getTime());
    });

    it('parseZkTimestamp handles two-digit year', () => {
      const ts = parseZkTimestamp('26-10-14 08:01:02');
      expect(ts).toBe(new Date(2026, 9, 14, 8, 1, 2).getTime());
    });

    it('parseZkTimestamp rejects garbage', () => {
      expect(parseZkTimestamp('NOT A DATE')).toBeNull();
    });

    it('zkStatusToDirection maps check/break/OT codes', () => {
      expect(zkStatusToDirection(0)).toBe('in');
      expect(zkStatusToDirection(1)).toBe('out');
      expect(zkStatusToDirection(2)).toBe('out');
      expect(zkStatusToDirection(3)).toBe('in');
      expect(zkStatusToDirection(4)).toBe('in');
      expect(zkStatusToDirection(5)).toBe('out');
      expect(zkStatusToDirection(99)).toBe('in');
    });
  });

  describe('ZktecoAdapter (ADMS /iclock/cdata)', () => {
    const adapter = new ZktecoAdapter();
    const push = (over: any = {}) => ({
      sn: 'ZK-001',
      method: 'POST',
      query: { SN: 'ZK-001', table: 'ATTLOG', Stamp: '26' },
      headers: {},
      bodyText: '',
      ...over,
    });

    it('GET request is handshake', () => {
      expect(adapter.isHandshake(push({ method: 'GET', query: { SN: 'ZK-001', options: 'all' } }))).toBe(true);
    });

    it('handshake response contains ADMS config lines', () => {
      const res = adapter.buildHandshake('ZK-001');
      expect(res.body).toContain('GET OPTION FROM: ZK-001');
      expect(res.body).toContain('Realtime=1');
      expect(res.body).toContain('Encrypt=None');
      expect(res.contentType).toContain('text/plain');
    });

    it('parses ATTLOG tab-separated lines with status mapping and photo', () => {
      const body = [
        '1001\t2026-10-14 08:01:02\t0\t1\t',
        '1001\t2026-10-14 17:30:00\t1\t1\t',
        '',
        '1002\t2026-10-14 09:00:00\t0\t4\tIMG_0001.jpg',
      ].join('\r\n');
      const punches = adapter.parsePush(push({ bodyText: body }));
      expect(punches).toHaveLength(3);
      expect(punches[0]).toMatchObject({ devicePin: '1001', direction: 'in' });
      expect(punches[1]).toMatchObject({ devicePin: '1001', direction: 'out' });
      expect(punches[2]).toMatchObject({ devicePin: '1002', direction: 'in', photo: 'IMG_0001.jpg' });
    });

    it('ignores non-ATTLOG tables and malformed lines', () => {
      expect(adapter.parsePush(push({ query: { table: 'OPERLOG' }, bodyText: 'x\ty' }))).toHaveLength(0);
      expect(adapter.parsePush(push({ bodyText: 'garbage line without tabs' }))).toHaveLength(0);
    });

    it('push response is "OK <n>" for firmware stamp advance', () => {
      const res = adapter.buildPushResponse(push(), [{ devicePin: '1', ts: 1, direction: 'in' }], []);
      expect(res.body).toBe('OK 1\r\n');
    });
  });



  it('Fingerspot reuses ZK ADMS protocol with own vendor', () => {
    const adapter = new FingerspotAdapter();
    expect(adapter.vendor).toBe(DeviceVendor.FINGERSPOT);
    const punches = adapter.parsePush({
      sn: 'FS-1', method: 'POST', query: { table: 'ATTLOG' }, headers: {},
      bodyText: '2001\t26-10-14 07:59:59\t0\t1\t',
    });
    expect(punches).toHaveLength(1);
    expect(punches[0]).toMatchObject({ devicePin: '2001', direction: 'in' });
    expect(punches[0].ts).toBe(new Date(2026, 9, 14, 7, 59, 59).getTime());
  });

  it('Solution tolerates pipe and comma separated rows', () => {
    const adapter = new SolutionAdapter();
    expect(adapter.vendor).toBe(DeviceVendor.SOLUTION);
    const punches = adapter.parsePush({
      sn: 'SL-1', method: 'POST', query: { table: 'ATTLOG' }, headers: {},
      bodyText: ['3001|2026-10-14 08:00:00|0', '3002,2026-10-14 08:05:00,1'].join('\n'),
    });
    expect(punches).toHaveLength(2);
    expect(punches[0]).toMatchObject({ devicePin: '3001', direction: 'in' });
    expect(punches[1]).toMatchObject({ devicePin: '3002', direction: 'out' });
  });

  describe('HikvisionAdapter (ISAPI HTTP-notify)', () => {
    const adapter = new HikvisionAdapter();
    const push = (bodyText: string, query: Record<string, string> = {}) => ({
      sn: 'HIK-MAC', method: 'POST', query, headers: {}, bodyText,
    });

    it('parses XML EventNotificationAlert auth-success (5/1)', () => {
      const xml = `<?xml version="1.0"?><EventNotificationAlert><majorType>5</majorType><minorType>1</minorType><time>2026-10-14T08:16:09+07:00</time><employeeNoString>100054</employeeNoString><MAC>aa:bb:cc</MAC></EventNotificationAlert>`;
      const punches = adapter.parsePush(push(xml));
      expect(punches).toHaveLength(1);
      expect(punches[0]).toMatchObject({ devicePin: '100054', direction: 'in' });
      expect(punches[0].ts).toBe(Date.parse('2026-10-14T08:16:09+07:00'));
    });

    it('skips non-auth events (major 5 minor 2 = denied)', () => {
      const xml = `<EventNotificationAlert><majorType>5</majorType><minorType>2</minorType><time>2026-10-14T08:16:09+07:00</time><employeeNoString>100054</employeeNoString></EventNotificationAlert>`;
      expect(adapter.parsePush(push(xml))).toHaveLength(0);
    });

    it('parses JSON AcsEvent InfoList and honors ?direction=out', () => {
      const json = JSON.stringify({
        AcsEvent: {
          InfoList: [
            { major: 5, minor: 1, time: '2026-10-14T17:45:00+07:00', employeeNoString: '100054' },
            { major: 5, minor: 1, time: '2026-10-14T17:46:00+07:00', employeeNoString: '100055' },
          ],
        },
      });
      const punches = adapter.parsePush(push(json, { direction: 'out' }));
      expect(punches).toHaveLength(2);
      expect(punches[0]).toMatchObject({ devicePin: '100054', direction: 'out' });
    });

    it('acks with XML or JSON matching the request shape', () => {
      expect(adapter.buildPushResponse(push('<EventNotificationAlert/>'), [], []).contentType).toContain('xml');
      expect(adapter.buildPushResponse(push('{"a":1}'), [], []).body).toContain('"statusCode":1');
    });
  });

  describe('registry', () => {
    it('resolves all supported vendors case-insensitively', () => {
      expect(getDeviceAdapter('zkteco').vendor).toBe(DeviceVendor.ZKTECO);
      expect(getDeviceAdapter('HikVision').vendor).toBe(DeviceVendor.HIKVISION);
      expect(getDeviceAdapter('solution').vendor).toBe(DeviceVendor.SOLUTION);
      expect(getDeviceAdapter('Fingerspot').vendor).toBe(DeviceVendor.FINGERSPOT);
    });

    it('throws on unknown vendor', () => {
      expect(() => getDeviceAdapter('ACME')).toThrow(BadRequestException);
    });
  });
});
