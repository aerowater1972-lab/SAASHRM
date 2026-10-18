-- Asset gap closure: request/requisition, transfer, disposal (tutup gap vs Talenta)
-- 1. AssetRequest (pengajuan aset oleh karyawan, workflow approve + fulfil alokasi aset)
-- 2. AssetTransfer (mutasi aset antar karyawan / stok)
-- 3. AssetDisposal (pemutusan / penjualan aset)

CREATE TABLE IF NOT EXISTS "AssetRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "requesterId" TEXT NOT NULL,
  "assetCategory" "AssetCategory",
  "title" TEXT NOT NULL,
  "description" TEXT,
  "reason" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "assignedAssetId" TEXT,
  "fulfilledAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssetRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AssetRequest_tenantId_idx" ON "AssetRequest"("tenantId");
CREATE INDEX IF NOT EXISTS "AssetRequest_status_idx" ON "AssetRequest"("status");
CREATE INDEX IF NOT EXISTS "AssetRequest_requesterId_idx" ON "AssetRequest"("requesterId");
ALTER TABLE "AssetRequest" ADD CONSTRAINT "AssetRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetRequest" ADD CONSTRAINT "AssetRequest_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssetRequest" ADD CONSTRAINT "AssetRequest_assignedAssetId_fkey" FOREIGN KEY ("assignedAssetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "AssetTransfer" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "fromEmployeeId" TEXT,
  "toEmployeeId" TEXT,
  "reason" TEXT,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "transferredAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssetTransfer_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AssetTransfer_tenantId_idx" ON "AssetTransfer"("tenantId");
CREATE INDEX IF NOT EXISTS "AssetTransfer_assetId_idx" ON "AssetTransfer"("assetId");
CREATE INDEX IF NOT EXISTS "AssetTransfer_status_idx" ON "AssetTransfer"("status");
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_fromEmployeeId_fkey" FOREIGN KEY ("fromEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_toEmployeeId_fkey" FOREIGN KEY ("toEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetTransfer" ADD CONSTRAINT "AssetTransfer_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "AssetDisposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "assetId" TEXT NOT NULL,
  "disposalDate" TIMESTAMP(3) NOT NULL,
  "reason" TEXT NOT NULL,
  "saleAmount" DECIMAL(18,2),
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedBy" TEXT NOT NULL,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssetDisposal_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "AssetDisposal_tenantId_idx" ON "AssetDisposal"("tenantId");
CREATE INDEX IF NOT EXISTS "AssetDisposal_assetId_idx" ON "AssetDisposal"("assetId");
CREATE INDEX IF NOT EXISTS "AssetDisposal_status_idx" ON "AssetDisposal"("status");
ALTER TABLE "AssetDisposal" ADD CONSTRAINT "AssetDisposal_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetDisposal" ADD CONSTRAINT "AssetDisposal_requestedBy_fkey" FOREIGN KEY ("requestedBy") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssetDisposal" ADD CONSTRAINT "AssetDisposal_approvedBy_fkey" FOREIGN KEY ("approvedBy") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
