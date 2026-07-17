-- CreateEnum
CREATE TYPE "AiMode" AS ENUM ('AUTO', 'AI_ASSISTED', 'DETERMINISTIC_ONLY');

-- CreateEnum
CREATE TYPE "AiRequestStatus" AS ENUM ('PROCESSING', 'COMPLETE', 'FALLBACK', 'FAILED');

-- CreateTable
CREATE TABLE "ai_prompt_versions" (
    "id" UUID NOT NULL,
    "tool" VARCHAR(100) NOT NULL,
    "version" VARCHAR(50) NOT NULL,
    "schema_name" VARCHAR(100) NOT NULL,
    "template_hash" CHAR(64) NOT NULL,
    "output_schema" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retired_at" TIMESTAMPTZ(3),

    CONSTRAINT "ai_prompt_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consent_record_id" UUID,
    "prompt_version_id" UUID,
    "tool" VARCHAR(100) NOT NULL,
    "capability" VARCHAR(100) NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "mode" "AiMode" NOT NULL DEFAULT 'AUTO',
    "status" "AiRequestStatus" NOT NULL DEFAULT 'PROCESSING',
    "provider" VARCHAR(100),
    "model" VARCHAR(100),
    "provider_request_id" VARCHAR(255),
    "input_hash" CHAR(64) NOT NULL,
    "output_hash" CHAR(64),
    "latency_ms" INTEGER,
    "input_tokens" INTEGER,
    "output_tokens" INTEGER,
    "error_code" VARCHAR(100),
    "fallback_used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),

    CONSTRAINT "ai_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_prompt_versions_tool_active_created_at_idx" ON "ai_prompt_versions"("tool", "active", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ai_prompt_versions_tool_version_key" ON "ai_prompt_versions"("tool", "version");

-- CreateIndex
CREATE INDEX "ai_requests_user_id_created_at_idx" ON "ai_requests"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_requests_tool_status_created_at_idx" ON "ai_requests"("tool", "status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_requests_provider_request_id_idx" ON "ai_requests"("provider_request_id");

-- AddForeignKey
ALTER TABLE "ai_prompt_versions" ADD CONSTRAINT "ai_prompt_versions_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_consent_record_id_fkey" FOREIGN KEY ("consent_record_id") REFERENCES "consent_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_prompt_version_id_fkey" FOREIGN KEY ("prompt_version_id") REFERENCES "ai_prompt_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
