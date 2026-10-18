-- Asset maintenance tracking (tutup gap: Asset Depresiasi & Jadwal Perbaikan)
-- 1. Asset.location + Asset.warrantyExpiry (sudah direferensikan frontend create-asset form)
-- 2. AssetMaintenanceRequest (permintaan perbaikan/servis dengan persetujuan)

ALTER TABLE "Asset" ADD COLUMN IF NOT EXISTS "location" TEXT;
ALTER TABLE "Asset" ADD COLUMN IF NOT EXISTS "warrantyExpiry" TIMESTAMP(3);

DO $$ BEGIN
  CREATE TYPE "AssetMaintenanceType" AS ENUM ('REPAIR', 'SERVICING', 'INSPECTION', 'CLEANING', 'CALIBRATION', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "AssetMaintenanceRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "requestedBy" TEXT NOT NULL,
  "type" "AssetMaintenanceType" NOT NULL,
  "description" TEXT NOT NULL,
  "scheduledDate" TIMESTAMP(3),
  "completedDate" TIMESTAMP(3),
  "cost" DECIMAL(18,2),
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssetMaintenanceRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AssetMaintenanceRequest_tenantId_idx" ON "AssetMaintenanceRequest"("tenantId");
CREATE INDEX IF NOT EXISTS "AssetMaintenanceRequest_assetId_idx" ON "AssetMaintenanceRequest"("assetId");
CREATE INDEX IF NOT EXISTS "AssetMaintenanceRequest_status_idx" ON "AssetMaintenanceRequest"("status");
ALTER TABLE "AssetMaintenanceRequest" ADD CONSTRAINT "AssetMaintenanceRequest_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetMaintenanceRequest" ADD CONSTRAINT "AssetMaintenanceRequest_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetMaintenanceRequest" ADD CONSTRAINT "AssetMaintenanceRequest_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
