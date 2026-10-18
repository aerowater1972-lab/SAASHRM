-- FieldTerritory employeeId bukan lagi unique (dukung banyak wilayah per karyawan).
-- Index ini dibuat via CREATE UNIQUE INDEX, sehingga DROP CONSTRAINT pada migrasi
-- sebelumnya tidak menghapusnya — drop secara eksplisit.
DROP INDEX IF EXISTS "FieldTerritory_employeeId_key";
