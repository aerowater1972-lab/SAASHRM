-- Forms / Surveys / Polls module (Talenta-style forms)
-- 1. Enums: FormType, FormStatus, FormFieldType
-- 2. Tables: Form, FormField, FormResponse

DO $$ BEGIN
  CREATE TYPE "FormType" AS ENUM ('FORM', 'SURVEY', 'POLL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "FormStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CLOSED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "FormFieldType" AS ENUM ('TEXT', 'TEXTAREA', 'NUMBER', 'DATE', 'SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DROPDOWN', 'RATING', 'LIKERT_5', 'NPS', 'BOOLEAN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Form" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "type" "FormType" NOT NULL DEFAULT 'FORM',
  "status" "FormStatus" NOT NULL DEFAULT 'DRAFT',
  "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
  "allowMultipleResponses" BOOLEAN NOT NULL DEFAULT true,
  "targetScope" TEXT,
  "shareToken" TEXT,
  "startDate" TIMESTAMP(3),
  "endDate" TIMESTAMP(3),
  "thankYouMessage" TEXT,
  "settings" JSONB NOT NULL DEFAULT '{}',
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "Form_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Form_shareToken_key" ON "Form"("shareToken");
CREATE INDEX IF NOT EXISTS "Form_tenantId_status_idx" ON "Form"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "Form_tenantId_type_status_idx" ON "Form"("tenantId", "type", "status");

CREATE TABLE IF NOT EXISTS "FormField" (
  "id" TEXT NOT NULL,
  "formId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "fieldType" "FormFieldType" NOT NULL,
  "options" JSONB,
  "isRequired" BOOLEAN NOT NULL DEFAULT false,
  "order" INTEGER NOT NULL DEFAULT 0,
  "placeholder" TEXT,
  "validation" JSONB,
  "conditionalLogic" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FormField_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FormField_formId_order_idx" ON "FormField"("formId", "order");

CREATE TABLE IF NOT EXISTS "FormResponse" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "formId" TEXT NOT NULL,
  "respondentId" TEXT,
  "respondentName" TEXT,
  "answers" JSONB NOT NULL,
  "durationMs" INTEGER,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FormResponse_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FormResponse_tenantId_formId_idx" ON "FormResponse"("tenantId", "formId");
CREATE INDEX IF NOT EXISTS "FormResponse_formId_respondentId_idx" ON "FormResponse"("formId", "respondentId");

-- FKs (NOT VALID-safe: applied directly; drop first on re-run to stay idempotent)
DO $$ BEGIN
  ALTER TABLE "Form" ADD CONSTRAINT "Form_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "FormField" ADD CONSTRAINT "FormField_formId_fkey" FOREIGN KEY ("formId") REFERENCES "Form"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "FormResponse" ADD CONSTRAINT "FormResponse_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "FormResponse" ADD CONSTRAINT "FormResponse_formId_fkey" FOREIGN KEY ("formId") REFERENCES "Form"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
