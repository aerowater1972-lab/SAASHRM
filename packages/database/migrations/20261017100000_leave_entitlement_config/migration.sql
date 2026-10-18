-- P1(e): konfigurasi entitlement cuti per jenis (mengganti hardcode 12).
--   - annualEntitlementDays : kuota tahunan per jenis (NULL = non-akrual)
--   - entitlementProrata    : prorata kuota by masa kerja (< 12 bulan -> proporsional)
--   - entitlementRounding   : kebijakan pembulatan kuota DOWN | UP | NEAREST (default DOWN)
-- Idempoten dengan guarded ADD COLUMN agar aman dijalankan ulang.

ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "annualEntitlementDays" INTEGER;
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "entitlementProrata" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "entitlementRounding" TEXT;
