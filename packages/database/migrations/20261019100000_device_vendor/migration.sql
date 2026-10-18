-- Vendor mesin absensi: parser/push endpoint berbeda per merek
-- (ZKTeco ADMS, Hikvision ISAPI, Solution ADMS, Fingerspot iFingers).
CREATE TYPE "DeviceVendor" AS ENUM ('GENERIC', 'ZKTECO', 'HIKVISION', 'SOLUTION', 'FINGERSPOT');

ALTER TABLE "BiometricDevice" ADD COLUMN "vendor" "DeviceVendor" NOT NULL DEFAULT 'GENERIC';