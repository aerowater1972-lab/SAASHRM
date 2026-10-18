-- Audit Talenta parity:
-- G1 — Validasi jaringan kantor per lokasi kerja: kolom allowlist IP-CIDR &
--      SSID WiFi di WorkLocation. Bila keduanya kosong, clock-in tetap bebas
--      (tidak ada restriksi dikonfigurasi).
-- G2 — Push notification ESS: tabel token Expo Push per perangkat.

-- WorkLocation: allowlist jaringan (idempoten bila kolom sudah ada)
DO $$ BEGIN
  ALTER TABLE "WorkLocation" ADD COLUMN "allowedIpCidrs" TEXT[] DEFAULT ARRAY[]::TEXT[];
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "WorkLocation" ADD COLUMN "allowedWifiSsids" TEXT[] DEFAULT ARRAY[]::TEXT[];
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

-- DevicePushToken
CREATE TABLE IF NOT EXISTS "DevicePushToken" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'EXPO',
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "DevicePushToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DevicePushToken_employeeId_token_key"
  ON "DevicePushToken"("employeeId", "token");
CREATE INDEX IF NOT EXISTS "DevicePushToken_employeeId_idx"
  ON "DevicePushToken"("employeeId");

DO $$ BEGIN
  ALTER TABLE "DevicePushToken" ADD CONSTRAINT "DevicePushToken_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
