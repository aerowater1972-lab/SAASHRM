import { DeviceVendor } from './device-adapter';
import { ZktecoAdapter } from './zkteco.adapter';

/**
 * Adaptor Fingerspot — firmware mesin Fingerspot (Revo/Venus/FIP series)
 * memakai protokol push ADMS-ZKTeco (endpoint /iclock/cdata, ATTLOG
 * tab-separated); manager internal mereka juga berbicara protokol yang sama.
 * Perbedaan ringan yang ditoleransi: timestamp dua digit tahun (sudah
 * ditangani parseZkTimestamp) dan body tanpa trailing CRLF.
 */
export class FingerspotAdapter extends ZktecoAdapter {
  readonly vendor = DeviceVendor.FINGERSPOT;
}
