-- Shift lifecycle parity vs Talenta: roster DRAFT/PUBLISHED + ShiftSwapRequest workflow
-- (swap approval dua tahap: target employee -> HR/admin, eksekusi atomic, notifikasi)
-- 1. Roster.status: tambah nilai DRAFT + PUBLISHED (default baru DRAFT untuk roster baru)
-- 2. Roster: flag publish (isPublished/publishedAt/publishedById)
-- 3. Tabel ShiftSwapRequest + relasi bernama ke RosterEntry/Employee

ALTER TYPE "RosterStatus" ADD VALUE IF NOT EXISTS 'DRAFT';
ALTER TYPE "RosterStatus" ADD VALUE IF NOT EXISTS 'PUBLISHED';

-- 10. Default 'DRAFT' diterapkan di migrasi terpisah 20261023170001_shift_lifecycle_swap_default
--     (Postgres melarang memakai nilai enum baru dalam transaksi yang sama / error 55P04).
ALTER TABLE "Roster" ADD COLUMN IF NOT EXISTS "isPublished" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Roster" ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
ALTER TABLE "Roster" ADD COLUMN IF NOT EXISTS "publishedById" TEXT;

DO $$ BEGIN
  CREATE TYPE "SwapRequestStatus" AS ENUM ('PENDING', 'TARGET_APPROVED', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "ShiftSwapRequest" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "rosterId" TEXT NOT NULL,
  "requesterEntryId" TEXT NOT NULL,
  "targetEntryId" TEXT NOT NULL,
  "requesterId" TEXT NOT NULL,
  "targetEmployeeId" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "reason" TEXT,
  "status" "SwapRequestStatus" NOT NULL DEFAULT 'PENDING',
  "decidedById" TEXT,
  "decidedAt" TIMESTAMP(3),
  "swapPairKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ShiftSwapRequest_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ShiftSwapRequest_swapPairKey_key" ON "ShiftSwapRequest"("swapPairKey");
CREATE INDEX IF NOT EXISTS "ShiftSwapRequest_tenantId_status_idx" ON "ShiftSwapRequest"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "ShiftSwapRequest_tenantId_requesterId_idx" ON "ShiftSwapRequest"("tenantId", "requesterId");
CREATE INDEX IF NOT EXISTS "ShiftSwapRequest_tenantId_targetEmployeeId_idx" ON "ShiftSwapRequest"("tenantId", "targetEmployeeId");
DO $$ BEGIN
  ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "Roster"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_requesterEntryId_fkey" FOREIGN KEY ("requesterEntryId") REFERENCES "RosterEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_targetEntryId_fkey" FOREIGN KEY ("targetEntryId") REFERENCES "RosterEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "ShiftSwapRequest" ADD CONSTRAINT "ShiftSwapRequest_targetEmployeeId_fkey" FOREIGN KEY ("targetEmployeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
