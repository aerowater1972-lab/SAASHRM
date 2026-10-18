-- Expense Reimbursement & Bukti Upload
-- Add payment method + bank transfer fields, policy model, claim history, receipt storage

-- 1. Enum pembayaran (jika belum ada)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'expense_payment_method') THEN
    CREATE TYPE "ExpensePaymentMethod" AS ENUM ('BANK_TRANSFER', 'VOUCHER', 'CASH', 'OTHER');
  END IF;
END $$;

-- 2. Kolom pelacakan unit & pembayaran ke ExpenseClaim
ALTER TABLE "ExpenseClaim"
  ADD COLUMN "departmentId" TEXT,
  ADD COLUMN "entityId" TEXT,
  ADD COLUMN "paymentMethod" "ExpensePaymentMethod",
  ADD COLUMN "paymentReference" TEXT,
  ADD COLUMN "transferToBank" TEXT,
  ADD COLUMN "depositorName" TEXT,
  ADD COLUMN "transferDate" TIMESTAMP(3);

-- 3. Buat tabel riwayat status klaim
CREATE TABLE "ExpenseClaimHistory" (
    "id" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "changeBy" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "oldStatus" TEXT,
    "newStatus" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExpenseClaimHistory_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ExpenseClaimHistory_claimId_createdAt_idx" ON "ExpenseClaimHistory"("claimId" ASC);

-- 4. Buat tabel kebijakan pengeluaran (plafon per kategori & karyawan)
CREATE TABLE "ExpensePolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isValid" BOOLEAN NOT NULL DEFAULT TRUE,
    "isActive" BOOLEAN NOT NULL DEFAULT TRUE,
    "effectiveFrom" TIMESTAMP(3),
    "effectiveTo" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ExpensePolicy_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExpensePolicy_tenantId_name_key" ON "ExpensePolicy"("tenantId" ASC, "name" ASC);
CREATE INDEX "ExpensePolicy_tenantId_isActive_idx" ON "ExpensePolicy"("tenantId" ASC, "isActive" ASC);

CREATE TABLE "ExpensePolicyItem" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "maxPerClaim" DECIMAL(18,2) NOT NULL,
    "maxPerEmployee" DECIMAL(18,2) NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExpensePolicyItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ExpensePolicyItem_policyId_category_idx" ON "ExpensePolicyItem"("policyId" ASC, "category" ASC);

-- 5. Buat tabel lampiran bukti (receipt) terpisah dari klaim
CREATE TABLE "ReceiptAttachment" (
    "id" TEXT NOT NULL,
    "claimId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "uploadedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReceiptAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ReceiptAttachment_claimId_idx" ON "ReceiptAttachment"("claimId" ASC);

-- 6. Foreign keys
ALTER TABLE "ExpenseClaim"
  ADD CONSTRAINT "ExpenseClaim_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "ExpenseClaim_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "TenantEntity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ExpenseClaimHistory"
  ADD CONSTRAINT "ExpenseClaimHistory_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "ExpenseClaim"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExpensePolicy"
  ADD CONSTRAINT "ExpensePolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ExpensePolicyItem"
  ADD CONSTRAINT "ExpensePolicyItem_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "ExpensePolicy"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReceiptAttachment"
  ADD CONSTRAINT "ReceiptAttachment_claimId_fkey" FOREIGN KEY ("claimId") REFERENCES "ExpenseClaim"("id") ON DELETE CASCADE ON UPDATE CASCADE;
