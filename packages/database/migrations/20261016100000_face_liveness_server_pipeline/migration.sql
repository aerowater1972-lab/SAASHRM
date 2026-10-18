-- P0 server-side face pipeline (Talenta liveness — batch 2, effort besar).
-- Menutup tiga gap yang lebih mudah dieksploitasi:
--   1) token replay lintas instance  → LivenessTokenUse (registry single-use PERSISTEN)
--   2) enroll tanpa liveness nyata    → FaceLivenessSession (server menjalankan provider)
--   3) embedding palsu                → FaceLivenessSession.embedding (hasil ekstraksi SERVER)

CREATE TABLE IF NOT EXISTS "LivenessTokenUse" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "sessionId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LivenessTokenUse_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LivenessTokenUse_tokenHash_key"
  ON "LivenessTokenUse"("tokenHash");
CREATE INDEX IF NOT EXISTS "LivenessTokenUse_tenantId_employeeId_idx"
  ON "LivenessTokenUse"("tenantId", "employeeId");
CREATE INDEX IF NOT EXISTS "LivenessTokenUse_expiresAt_idx"
  ON "LivenessTokenUse"("expiresAt");

CREATE TABLE IF NOT EXISTS "FaceLivenessSession" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "live" BOOLEAN NOT NULL DEFAULT false,
    "liveScore" DOUBLE PRECISION,
    "embedding" TEXT,
    "frameCount" INTEGER NOT NULL DEFAULT 0,
    "failureReason" TEXT,
    "issuedToken" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "FaceLivenessSession_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FaceLivenessSession_tenantId_employeeId_idx"
  ON "FaceLivenessSession"("tenantId", "employeeId");
CREATE INDEX IF NOT EXISTS "FaceLivenessSession_expiresAt_idx"
  ON "FaceLivenessSession"("expiresAt");
