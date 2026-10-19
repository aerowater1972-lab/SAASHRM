-- EventCalendar model (Talenta parity) + EventType enum.
-- Applied via `npx prisma migrate dev`.

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('BIRTHDAY', 'WORK_ANNIVERSARY', 'CONTRACT_RENEWAL', 'ONBOARDING', 'COMPANY_EVENT', 'OTHER');

-- CreateTable
CREATE TABLE "EventCalendar" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "EventType" NOT NULL DEFAULT 'OTHER',
    "eventDate" TIMESTAMP(3) NOT NULL,
    "isRecurring" BOOLEAN NOT NULL DEFAULT false,
    "reminderDaysAhead" JSON NOT NULL DEFAULT '[]',
    "relatedEmployeeId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "EventCalendar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventCalendar_tenantId_type_eventDate_idx" ON "EventCalendar"("tenantId", "type", "eventDate");
CREATE INDEX "EventCalendar_tenantId_eventDate_idx" ON "EventCalendar"("tenantId", "eventDate");
CREATE INDEX "EventCalendar_tenantId_relatedEmployeeId_idx" ON "EventCalendar"("tenantId", "relatedEmployeeId");

-- AddForeignKey
ALTER TABLE "EventCalendar" ADD CONSTRAINT "EventCalendar_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "EventCalendar" ADD CONSTRAINT "EventCalendar_relatedEmployeeId_fkey" FOREIGN KEY ("relatedEmployeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "EventCalendar" ADD CONSTRAINT "EventCalendar_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
