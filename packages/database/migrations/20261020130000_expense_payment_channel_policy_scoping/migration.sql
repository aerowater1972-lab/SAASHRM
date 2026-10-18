-- Reimbursement: payment channel (payroll vs manual disbursement) & scoping kebijakan plafon
-- Menutup gap Talenta: disbursement di luar take-home pay + plafon per divisi/jabatan/periode/karyawan berhak

-- 1. Enum channel pembayaran & periode kebijakan
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'expense_payment_channel') THEN
    CREATE TYPE "ExpensePaymentChannel" AS ENUM ('PAYROLL', 'MANUAL');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'expense_policy_period') THEN
    CREATE TYPE "ExpensePolicyPeriod" AS ENUM ('NONE', 'MONTHLY', 'YEARLY');
  END IF;
END $$;

-- 2. Kolom baru ExpenseClaim
ALTER TABLE "ExpenseClaim"
  ADD COLUMN IF NOT EXISTS "paymentChannel" "ExpensePaymentChannel" NOT NULL DEFAULT 'PAYROLL',
  ADD COLUMN IF NOT EXISTS "policyId" TEXT;

ALTER TABLE "ExpenseClaim"
  ADD CONSTRAINT "ExpenseClaim_policyId_fkey"
  FOREIGN KEY ("policyId") REFERENCES "ExpensePolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 3. Scoping kebijakan (null = semua; eligible kosong = semua karyawan)
ALTER TABLE "ExpensePolicy"
  ADD COLUMN IF NOT EXISTS "departmentId" TEXT,
  ADD COLUMN IF NOT EXISTS "entityId" TEXT,
  ADD COLUMN IF NOT EXISTS "positionId" TEXT,
  ADD COLUMN IF NOT EXISTS "periodType" "ExpensePolicyPeriod" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "eligibleEmployeeIds" TEXT[] NOT NULL DEFAULT '{}';
