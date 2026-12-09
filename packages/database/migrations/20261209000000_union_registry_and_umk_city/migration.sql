-- ProvincialMinimumWage: dukung UMK level kota/kabupaten (city NULL = UMP provinsi)
ALTER TABLE "ProvincialMinimumWage" ADD COLUMN "city" TEXT;

DROP INDEX IF EXISTS "ProvincialMinimumWage_tenantId_province_year_key";
CREATE UNIQUE INDEX "ProvincialMinimumWage_tenantId_province_city_year_key" ON "ProvincialMinimumWage"("tenantId", "province", "city", "year");

DROP INDEX IF EXISTS "ProvincialMinimumWage_tenantId_province_idx";
CREATE INDEX "ProvincialMinimumWage_tenantId_province_city_idx" ON "ProvincialMinimumWage"("tenantId", "province", "city");

-- CreateTable: UnionRegistry (Addendum Serikat Pekerja)
CREATE TABLE "UnionRegistry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "registrationNo" TEXT NOT NULL,
    "registrationDate" TIMESTAMP(3) NOT NULL,
    "expiryDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "affiliation" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnionRegistry_pkey" PRIMARY KEY ("id")
);

-- CreateTable: UnionOfficer
CREATE TABLE "UnionOfficer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unionId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "appointedDate" TIMESTAMP(3) NOT NULL,
    "resignedDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnionOfficer_pkey" PRIMARY KEY ("id")
);

-- CreateTable: UnionMember
CREATE TABLE "UnionMember" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unionId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "joinedDate" TIMESTAMP(3) NOT NULL,
    "resignedDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnionMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UnionRegistry_tenantId_registrationNo_key" ON "UnionRegistry"("tenantId", "registrationNo");
CREATE INDEX "UnionRegistry_tenantId_status_idx" ON "UnionRegistry"("tenantId", "status");
CREATE INDEX "UnionOfficer_tenantId_unionId_idx" ON "UnionOfficer"("tenantId", "unionId");
CREATE INDEX "UnionOfficer_employeeId_idx" ON "UnionOfficer"("employeeId");
CREATE UNIQUE INDEX "UnionMember_tenantId_unionId_employeeId_key" ON "UnionMember"("tenantId", "unionId", "employeeId");
CREATE INDEX "UnionMember_tenantId_unionId_idx" ON "UnionMember"("tenantId", "unionId");
CREATE INDEX "UnionMember_employeeId_idx" ON "UnionMember"("employeeId");

-- AddForeignKey
ALTER TABLE "UnionRegistry" ADD CONSTRAINT "UnionRegistry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UnionOfficer" ADD CONSTRAINT "UnionOfficer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UnionOfficer" ADD CONSTRAINT "UnionOfficer_unionId_fkey" FOREIGN KEY ("unionId") REFERENCES "UnionRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnionOfficer" ADD CONSTRAINT "UnionOfficer_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnionMember" ADD CONSTRAINT "UnionMember_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "UnionMember" ADD CONSTRAINT "UnionMember_unionId_fkey" FOREIGN KEY ("unionId") REFERENCES "UnionRegistry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UnionMember" ADD CONSTRAINT "UnionMember_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
