-- P1(d): multi-level approval cuti (cermin OvertimeApprovalLevel/Route).
-- P1(e): konfigurasi entitlement cuti per jenis (mengganti hardcode 12).
-- Idempoten dengan guarded DDL agar aman dijalankan ulang.

-- P1(e) kolom entitlement pada LeaveType
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "annualEntitlementDays" INTEGER;
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "entitlementProrata" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "entitlementRounding" TEXT;

-- P1(d) flag multi-level pada LeaveType
ALTER TABLE "LeaveType" ADD COLUMN IF NOT EXISTS "multiLevelApproval" BOOLEAN NOT NULL DEFAULT false;

-- P1(d) tabel jenjang approval
CREATE TABLE IF NOT EXISTS "LeaveApprovalLevel" (
    "id"           TEXT NOT NULL,
    "tenantId"     TEXT NOT NULL,
    "leaveTypeId"  TEXT,
    "name"         TEXT NOT NULL,
    "order"        INTEGER NOT NULL DEFAULT 100,
    "approverRole" TEXT,
    "isActive"     BOOLEAN NOT NULL DEFAULT true,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveApprovalLevel_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeaveApprovalLevel_tenantId_leaveTypeId_idx" ON "LeaveApprovalLevel"("tenantId", "leaveTypeId");

-- P1(d) tabel rute approval per pengajuan (satu baris per level)
CREATE TABLE IF NOT EXISTS "LeaveApprovalRoute" (
    "id"             TEXT NOT NULL,
    "tenantId"       TEXT NOT NULL,
    "leaveRequestId" TEXT NOT NULL,
    "levelId"        TEXT NOT NULL,
    "approverId"     TEXT,
    "status"         TEXT NOT NULL DEFAULT 'pending',
    "note"           TEXT,
    "decidedAt"      TIMESTAMP(3),
    "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveApprovalRoute_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeaveApprovalRoute_levelId_leaveRequestId_key" ON "LeaveApprovalRoute"("levelId", "leaveRequestId");
CREATE INDEX IF NOT EXISTS "LeaveApprovalRoute_leaveRequestId_idx" ON "LeaveApprovalRoute"("leaveRequestId");

-- FK (guardian: hanya tambah bila belum ada)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveApprovalLevel_leaveTypeId_fkey') THEN
        ALTER TABLE "LeaveApprovalLevel" ADD CONSTRAINT "LeaveApprovalLevel_leaveTypeId_fkey"
            FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveApprovalRoute_leaveRequestId_fkey') THEN
        ALTER TABLE "LeaveApprovalRoute" ADD CONSTRAINT "LeaveApprovalRoute_leaveRequestId_fkey"
            FOREIGN KEY ("leaveRequestId") REFERENCES "LeaveRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveApprovalRoute_levelId_fkey') THEN
        ALTER TABLE "LeaveApprovalRoute" ADD CONSTRAINT "LeaveApprovalRoute_levelId_fkey"
            FOREIGN KEY ("levelId") REFERENCES "LeaveApprovalLevel"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
