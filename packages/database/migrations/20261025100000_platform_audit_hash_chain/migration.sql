-- CreateTable
CREATE TABLE "PlatformAuditEntry" (
    "id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "previousHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorEmail" TEXT,
    "tenantId" TEXT,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resourceId" TEXT,
    "metadata" JSON,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformAuditEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformAuditEntry_sequence_key" ON "PlatformAuditEntry"("sequence");

-- CreateIndex
CREATE INDEX "PlatformAuditEntry_createdAt_idx" ON "PlatformAuditEntry"("createdAt");

-- CreateIndex
CREATE INDEX "PlatformAuditEntry_actorId_createdAt_idx" ON "PlatformAuditEntry"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "PlatformAuditEntry_tenantId_createdAt_idx" ON "PlatformAuditEntry"("tenantId", "createdAt");
