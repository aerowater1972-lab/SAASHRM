-- P2 leave module: half-day slot, delegasi approval, assignment per department,
-- konversi lembur->cuti. Idempoten (guarded DDL) seperti migrasi sebelumnya.

-- P2(h): penanda setengah hari (AM/PM) pada pengajuan cuti
ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "halfDaySlot" TEXT;

-- P2(h2): cuti per-jam 1-8 (satu tanggal; totalDays = jam/8)
ALTER TABLE "LeaveRequest" ADD COLUMN IF NOT EXISTS "hoursRequested" INTEGER;

-- P2(q): penanda record lembur yang sudah dikonversi jadi hari cuti
ALTER TABLE "OvertimeRecord" ADD COLUMN IF NOT EXISTS "convertedToLeave" BOOLEAN NOT NULL DEFAULT false;

-- P2(l): delegasi approval cuti (atasan cuti -> delegate)
CREATE TABLE IF NOT EXISTS "LeaveApprovalDelegation" (
    "id"          TEXT NOT NULL,
    "tenantId"    TEXT NOT NULL,
    "delegatorId" TEXT NOT NULL,
    "delegateId"  TEXT NOT NULL,
    "startDate"   TIMESTAMP(3) NOT NULL,
    "endDate"     TIMESTAMP(3) NOT NULL,
    "reason"      TEXT,
    "isActive"    BOOLEAN NOT NULL DEFAULT true,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveApprovalDelegation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LeaveApprovalDelegation_tenantId_delegatorId_isActive_idx"
    ON "LeaveApprovalDelegation"("tenantId", "delegatorId", "isActive");
CREATE INDEX IF NOT EXISTS "LeaveApprovalDelegation_tenantId_delegateId_isActive_idx"
    ON "LeaveApprovalDelegation"("tenantId", "delegateId", "isActive");

-- P2(p): assignment jenis cuti per unit organisasi (department)
CREATE TABLE IF NOT EXISTS "LeaveTypeAssignment" (
    "id"           TEXT NOT NULL,
    "tenantId"     TEXT NOT NULL,
    "leaveTypeId"  TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaveTypeAssignment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeaveTypeAssignment_leaveTypeId_departmentId_key"
    ON "LeaveTypeAssignment"("leaveTypeId", "departmentId");
CREATE INDEX IF NOT EXISTS "LeaveTypeAssignment_tenantId_leaveTypeId_idx"
    ON "LeaveTypeAssignment"("tenantId", "leaveTypeId");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'LeaveTypeAssignment_leaveTypeId_fkey') THEN
        ALTER TABLE "LeaveTypeAssignment" ADD CONSTRAINT "LeaveTypeAssignment_leaveTypeId_fkey"
            FOREIGN KEY ("leaveTypeId") REFERENCES "LeaveType"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;