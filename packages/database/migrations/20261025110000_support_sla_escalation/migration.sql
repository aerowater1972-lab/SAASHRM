-- AlterTable
ALTER TABLE "SupportTicket" ADD COLUMN "escalationLevel" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "SupportTicket" ADD COLUMN "slaBreachedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "SupportTicket_slaDueAt_status_idx" ON "SupportTicket"("slaDueAt", "status");
