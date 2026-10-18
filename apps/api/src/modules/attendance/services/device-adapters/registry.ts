import { BadRequestException } from '@nestjs/common';
import { DeviceAdapter, DeviceVendor } from './device-adapter';
import { ZktecoAdapter } from './zkteco.adapter';
import { FingerspotAdapter } from './fingerspot.adapter';
import { SolutionAdapter } from './solution.adapter';
import { HikvisionAdapter } from './hikvision.adapter';

const ADAPTERS: Record<DeviceVendor, DeviceAdapter> = {
  [DeviceVendor.ZKTECO]: new ZktecoAdapter(),
  [DeviceVendor.FINGERSPOT]: new FingerspotAdapter(),
  [DeviceVendor.SOLUTION]: new SolutionAdapter(),
  [DeviceVendor.HIKVISION]: new HikvisionAdapter(),
};

/** Ambil adaptor berdasarkan vendor mesin (case-insensitive). */
export function getDeviceAdapter(vendor: string): DeviceAdapter {
  const key = String(vendor ?? '').trim().toUpperCase() as DeviceVendor;
  const adapter = ADAPTERS[key];
  if (!adapter) {
    throw new BadRequestException(
      `Vendor mesin tidak didukung: ${vendor}. Gunakan ZKTECO, FINGERSPOT, SOLUTION, atau HIKVISION`,
    );
  }
  return adapter;
}
