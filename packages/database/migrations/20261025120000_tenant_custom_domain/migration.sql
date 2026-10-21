-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN "customDomainVerified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Tenant" ADD COLUMN "customDomainVerifiedAt" TIMESTAMP(3);
