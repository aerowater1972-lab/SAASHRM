-- Timesheet follow-up: kolom alasan reject + kunci unik 4-kolom
-- agar entri project-only antar proyek tidak saling menimpa (bug B-1),
-- dan keputusan reject tercatat akuntabel (bug B-2).

-- Kolom baru (nullable → aman untuk data existing)
ALTER TABLE "TimesheetEntry" ADD COLUMN IF NOT EXISTS "rejectedReason" TEXT;

-- Hapus duplikat project-only sebelum unique ditegakkan:
-- untuk (employeeId, NULL taskId, projectId, workDate) yang rangkap,
-- gabungkan jam ke baris tertua lalu hapus sisanya.
DO $$
DECLARE
  r RECORD;
  keep_id TEXT;
  extra RECORD;
BEGIN
  FOR r IN
    SELECT "employeeId", "projectId", "workDate", COUNT(*) AS c
    FROM "TimesheetEntry"
    WHERE "taskId" IS NULL AND "projectId" IS NOT NULL
    GROUP BY "employeeId", "projectId", "workDate"
    HAVING COUNT(*) > 1
  LOOP
    SELECT "id" INTO keep_id
    FROM "TimesheetEntry"
    WHERE "employeeId" = r."employeeId"
      AND "taskId" IS NULL
      AND "projectId" = r."projectId"
      AND "workDate" = r."workDate"
    ORDER BY "createdAt" ASC
    LIMIT 1;
    FOR extra IN
      SELECT "id", "hours" FROM "TimesheetEntry"
      WHERE "employeeId" = r."employeeId"
        AND "taskId" IS NULL
        AND "projectId" = r."projectId"
        AND "workDate" = r."workDate"
        AND "id" <> keep_id
      ORDER BY "createdAt" ASC
    LOOP
      UPDATE "TimesheetEntry"
      SET "hours" = "hours" + extra."hours", "updatedAt" = CURRENT_TIMESTAMP
      WHERE "id" = keep_id;
      DELETE FROM "TimesheetEntry" WHERE "id" = extra."id";
    END LOOP;
  END LOOP;
END $$;

-- Kunci unik 4-kolom (mendukung banyak NULL di Postgres: baris NULL
-- dianggap berbeda, sehingga project-only tetap butuh findFirst di service)
CREATE UNIQUE INDEX IF NOT EXISTS "TimesheetEntry_employeeId_taskId_projectId_workDate_key"
  ON "TimesheetEntry"("employeeId", "taskId", "projectId", "workDate");
