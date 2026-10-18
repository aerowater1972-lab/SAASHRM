-- Analytics: tutup gap vs Talenta HR Analytics ("custom dashboard yang bisa
-- dikustomisasi sesuai kebutuhan people analytics & reporting").
-- Menambahkan model CustomDashboard + DashboardWidget.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'DashboardWidgetType') THEN
    CREATE TYPE "DashboardWidgetType" AS ENUM (
      'HEADCOUNT', 'ATTENDANCE', 'LEAVE', 'PAYROLL', 'TURNOVER',
      'RECRUITMENT', 'PERFORMANCE', 'BRADFORD', 'FLIGHT_RISK',
      'GENDER_PAY_GAP', 'WORKFORCE_COST'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CustomDashboard" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "layout" JSONB NOT NULL DEFAULT '{}',
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomDashboard_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CustomDashboard_tenantId_idx" ON "CustomDashboard"("tenantId");
CREATE INDEX IF NOT EXISTS "CustomDashboard_tenantId_isDefault_idx" ON "CustomDashboard"("tenantId", "isDefault");
ALTER TABLE "CustomDashboard" DROP CONSTRAINT IF EXISTS "CustomDashboard_tenantId_fkey";
ALTER TABLE "CustomDashboard" ADD CONSTRAINT "CustomDashboard_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomDashboard" DROP CONSTRAINT IF EXISTS "CustomDashboard_createdBy_fkey";
ALTER TABLE "CustomDashboard" ADD CONSTRAINT "CustomDashboard_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "DashboardWidget" (
  "id" TEXT NOT NULL,
  "dashboardId" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "type" "DashboardWidgetType" NOT NULL,
  "title" TEXT NOT NULL,
  "positionX" INTEGER NOT NULL DEFAULT 0,
  "positionY" INTEGER NOT NULL DEFAULT 0,
  "width" INTEGER NOT NULL DEFAULT 4,
  "height" INTEGER NOT NULL DEFAULT 3,
  "config" JSONB NOT NULL DEFAULT '{}',
  "isVisible" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DashboardWidget_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "DashboardWidget_tenantId_idx" ON "DashboardWidget"("tenantId");
CREATE INDEX IF NOT EXISTS "DashboardWidget_dashboardId_idx" ON "DashboardWidget"("dashboardId");
CREATE INDEX IF NOT EXISTS "DashboardWidget_tenantId_type_idx" ON "DashboardWidget"("tenantId", "type");
ALTER TABLE "DashboardWidget" DROP CONSTRAINT IF EXISTS "DashboardWidget_dashboardId_fkey";
ALTER TABLE "DashboardWidget" ADD CONSTRAINT "DashboardWidget_dashboardId_fkey" FOREIGN KEY ("dashboardId") REFERENCES "CustomDashboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DashboardWidget" DROP CONSTRAINT IF EXISTS "DashboardWidget_tenantId_fkey";
ALTER TABLE "DashboardWidget" ADD CONSTRAINT "DashboardWidget_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
