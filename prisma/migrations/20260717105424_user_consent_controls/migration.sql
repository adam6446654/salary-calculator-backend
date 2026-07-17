-- CreateEnum
CREATE TYPE "ConsentPurpose" AS ENUM ('AI_ASSISTANCE', 'DOCUMENT_PROCESSING', 'SENSITIVE_DOCUMENT_ANALYSIS', 'PUBLIC_WEB_RESEARCH', 'FILE_SEARCH', 'VOICE_RECORDING', 'REALTIME_PRACTICE', 'PERSONALIZATION', 'LOCATION_PROCESSING', 'RECRUITER_VISIBILITY', 'AGGREGATE_ANALYTICS');

-- CreateEnum
CREATE TYPE "ConsentAction" AS ENUM ('GRANTED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "consent_versions" (
    "id" UUID NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "notice" TEXT NOT NULL,
    "notice_hash" CHAR(64) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "effective_at" TIMESTAMPTZ(3) NOT NULL,
    "retired_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consent_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consent_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consent_version_id" UUID NOT NULL,
    "action" "ConsentAction" NOT NULL,
    "recorded_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" VARCHAR(50) NOT NULL,
    "evidence" JSONB,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consent_versions_purpose_active_effective_at_idx" ON "consent_versions"("purpose", "active", "effective_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "consent_versions_purpose_version_key" ON "consent_versions"("purpose", "version");

-- Only one notice can be current for a purpose. Retired versions remain available for history.
CREATE UNIQUE INDEX "consent_versions_one_active_per_purpose_idx" ON "consent_versions"("purpose") WHERE "active" = true;

-- CreateIndex
CREATE INDEX "consent_records_user_id_recorded_at_idx" ON "consent_records"("user_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "consent_records_user_id_consent_version_id_recorded_at_idx" ON "consent_records"("user_id", "consent_version_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "consent_records_consent_version_id_idx" ON "consent_records"("consent_version_id");

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_consent_version_id_fkey" FOREIGN KEY ("consent_version_id") REFERENCES "consent_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
