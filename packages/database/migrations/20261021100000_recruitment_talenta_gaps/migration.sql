-- Recruitment: tutup gap vs New Talenta Recruitment (menu Overview/Home, Job Listings, Candidates, Activity log)
-- 1. JobPosting.closingDate: batas waktu penerimaan lamaran (Talenta "Closing date" pada job openings)

ALTER TABLE "JobPosting" ADD COLUMN IF NOT EXISTS "closingDate" TIMESTAMP(3);

-- 2. Index pendukung query Overview/Home & Candidates (filter tenant+status, sort appliedAt)
CREATE INDEX IF NOT EXISTS "JobPosting_tenantId_status_idx" ON "JobPosting"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "Application_tenantId_status_idx" ON "Application"("tenantId", "status");
CREATE INDEX IF NOT EXISTS "Application_tenantId_appliedAt_idx" ON "Application"("tenantId", "appliedAt");
CREATE INDEX IF NOT EXISTS "Interview_applicationId_status_idx" ON "Interview"("applicationId", "status");

-- Recruitment P2: tutup gap vs Talenta Talent Acquisition (assessment builder,
-- AI scoring + CV parsing, talent pool, multi-portal posting, e-signature offer)
-- 1. Candidate: AI score, talent pool, CV parsing
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "aiScore" DECIMAL(5,2);
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "aiScoreReason" TEXT;
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "talentPool" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "cvParsedAt" TIMESTAMP(3);
ALTER TABLE "Candidate" ADD COLUMN IF NOT EXISTS "cvRawText" TEXT;
CREATE INDEX IF NOT EXISTS "Candidate_tenantId_talentPool_idx" ON "Candidate"("tenantId", "talentPool");
-- 2. JobPosting: multi-channel publish + share token
ALTER TABLE "JobPosting" ADD COLUMN IF NOT EXISTS "channels" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "JobPosting" ADD COLUMN IF NOT EXISTS "shareToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "JobPosting_shareToken_key" ON "JobPosting"("shareToken");
-- 3. Assessment builder (Talenta: custom assessment per role/stage)
CREATE TABLE IF NOT EXISTS "JobAssessment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "jobPostingId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "durationMins" INTEGER,
  "passingScore" DECIMAL(5,2),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JobAssessment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "AssessmentQuestion" (
  "id" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "questionText" TEXT NOT NULL,
  "questionType" TEXT NOT NULL DEFAULT 'MULTIPLE_CHOICE',
  "options" TEXT[] NOT NULL DEFAULT '{}',
  "correctAnswer" TEXT,
  "maxScore" DECIMAL(5,2) NOT NULL DEFAULT 10,
  "weight" DECIMAL(5,2) NOT NULL DEFAULT 1,
  "order" INTEGER NOT NULL DEFAULT 0,
  "competency" TEXT,
  CONSTRAINT "AssessmentQuestion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "CandidateAssessment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "assessmentId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'INVITED',
  "totalScore" DECIMAL(7,2),
  "maxScore" DECIMAL(7,2),
  "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "answers" JSONB,
  CONSTRAINT "CandidateAssessment_pkey" PRIMARY KEY ("id")
);
DO $$ BEGIN
  ALTER TABLE "JobAssessment" ADD CONSTRAINT "JobAssessment_jobPostingId_fkey" FOREIGN KEY ("jobPostingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AssessmentQuestion" ADD CONSTRAINT "AssessmentQuestion_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "JobAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "CandidateAssessment" ADD CONSTRAINT "CandidateAssessment_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "CandidateAssessment" ADD CONSTRAINT "CandidateAssessment_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "JobAssessment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "CandidateAssessment_applicationId_assessmentId_key" ON "CandidateAssessment"("applicationId", "assessmentId");
CREATE INDEX IF NOT EXISTS "JobAssessment_tenantId_jobPostingId_idx" ON "JobAssessment"("tenantId", "jobPostingId");
CREATE INDEX IF NOT EXISTS "AssessmentQuestion_assessmentId_order_idx" ON "AssessmentQuestion"("assessmentId", "order");
CREATE INDEX IF NOT EXISTS "CandidateAssessment_tenantId_assessmentId_idx" ON "CandidateAssessment"("tenantId", "assessmentId");
-- 4. Offer e-signature (Talenta: seamless onboarding integration, sign dokumen)
ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "signedAt" TIMESTAMP(3);
ALTER TABLE "Offer" ADD COLUMN IF NOT EXISTS "signatureRef" TEXT;
