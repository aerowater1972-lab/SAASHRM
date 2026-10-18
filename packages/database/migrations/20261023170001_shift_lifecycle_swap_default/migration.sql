-- Terpisah dari 20261023170000: nilai enum 'DRAFT' harus committed dulu
-- sebelum dipakai sebagai DEFAULT (Postgres error 55P04).
ALTER TABLE "Roster" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
