-- Timesheet rowKey: kunci idempotensi non-nullable untuk upsert.
-- Unique nullable Postgres tidak menegakkan NULL=NULL, sehingga entri
-- project-only (taskId NULL) bisa duplikat & saling menimpa (bug B-1).

-- Backfill rowKey dari taskId/projectId yang ada
ALTER TABLE "TimesheetEntry" ADD COLUMN "rowKey" TEXT NOT NULL DEFAULT '';

UPDATE "TimesheetEntry"
SET "rowKey" = 'task:' || COALESCE("taskId", '') || '|proj:' || COALESCE("projectId", '')
WHERE "rowKey" = '';

-- Hapus unique lama yang tidak protektif terhadap NULL
DROP INDEX IF EXISTS "TimesheetEntry_employeeId_taskId_workDate_key";
DROP INDEX IF EXISTS "TimesheetEntry_employeeId_taskId_projectId_workDate_key";

-- Unique baru yang benar-benar ditegakkan
CREATE UNIQUE INDEX "TimesheetEntry_employeeId_rowKey_workDate_key"
  ON "TimesheetEntry"("employeeId", "rowKey", "workDate");

-- Kolom rejectedReason ditambahkan oleh sesi sebelumnya tanpa migrasi;
-- dibuat idempoten agar migrate tidak gagal bila sudah ada.
DO $$ BEGIN
  ALTER TABLE "TimesheetEntry" ADD COLUMN "rejectedReason" TEXT;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
