-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "TaxDatasetStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "TaxableComponent" AS ENUM ('BASE_SALARY', 'BONUS', 'COMMISSION', 'EMPLOYER_CONTRIBUTION', 'BENEFITS', 'GROSS_TAXABLE_INCOME');

-- CreateEnum
CREATE TYPE "DeductionKind" AS ENUM ('PERCENTAGE', 'FLAT');

-- CreateEnum
CREATE TYPE "SavedResourceType" AS ENUM ('CALCULATION', 'COMPARISON');

-- CreateEnum
CREATE TYPE "ExportFormat" AS ENUM ('PDF', 'CSV');

-- CreateEnum
CREATE TYPE "ExportStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETE', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "TokenPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'ACTIVE', 'COMPLETE', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255),
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "email_verified_at" TIMESTAMPTZ(3),
    "terms_accepted_at" TIMESTAMPTZ(3),
    "terms_version" VARCHAR(50),
    "token_version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "disabled_by_id" UUID,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "replaced_by_token_id" UUID,
    "reuse_detected_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_verification_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(255) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "countries" (
    "code" CHAR(2) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "default_currency" CHAR(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "countries_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "tax_years" (
    "id" UUID NOT NULL,
    "country_code" CHAR(2) NOT NULL,
    "year" INTEGER NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "currency" CHAR(3) NOT NULL,
    "status" "TaxDatasetStatus" NOT NULL DEFAULT 'DRAFT',
    "rule_version" INTEGER NOT NULL DEFAULT 1,
    "official_source_name" VARCHAR(200),
    "official_source_url" VARCHAR(1000),
    "last_reviewed_at" DATE,
    "require_contiguous_brackets" BOOLEAN NOT NULL DEFAULT true,
    "base_salary_taxable" BOOLEAN NOT NULL DEFAULT true,
    "bonus_taxable" BOOLEAN NOT NULL DEFAULT true,
    "commission_taxable" BOOLEAN NOT NULL DEFAULT true,
    "employer_contribution_taxable" BOOLEAN NOT NULL DEFAULT false,
    "benefits_taxable" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tax_years_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_brackets" (
    "id" UUID NOT NULL,
    "tax_year_id" UUID NOT NULL,
    "lower_bound" DECIMAL(24,8) NOT NULL,
    "upper_bound" DECIMAL(24,8),
    "rate_percent" DECIMAL(9,6) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tax_brackets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deduction_rules" (
    "id" UUID NOT NULL,
    "tax_year_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "kind" "DeductionKind" NOT NULL,
    "rate_percent" DECIMAL(9,6),
    "flat_amount" DECIMAL(24,8),
    "cap_amount" DECIMAL(24,8),
    "taxable_basis" "TaxableComponent" NOT NULL,
    "description" VARCHAR(500),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deduction_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exchange_rates" (
    "id" UUID NOT NULL,
    "base_currency" CHAR(3) NOT NULL,
    "target_currency" CHAR(3) NOT NULL,
    "rate" DECIMAL(28,12) NOT NULL,
    "source" VARCHAR(100) NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_calculations" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(150),
    "input_payload" JSONB NOT NULL,
    "result_payload" JSONB NOT NULL,
    "recalculated_result_payload" JSONB,
    "recalculated_at" TIMESTAMPTZ(3),
    "tax_year_id" UUID,
    "tax_rule_version" INTEGER,
    "exchange_rate_fetched_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saved_calculations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_comparisons" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "label" VARCHAR(150),
    "offer_a_input_payload" JSONB NOT NULL,
    "offer_b_input_payload" JSONB NOT NULL,
    "result_payload" JSONB NOT NULL,
    "recalculated_result_payload" JSONB,
    "recalculated_at" TIMESTAMPTZ(3),
    "offer_a_tax_year_id" UUID,
    "offer_b_tax_year_id" UUID,
    "offer_a_tax_rule_version" INTEGER,
    "offer_b_tax_rule_version" INTEGER,
    "exchange_rate_fetched_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saved_comparisons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "share_links" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "resource_type" "SavedResourceType" NOT NULL,
    "calculation_id" UUID,
    "comparison_id" UUID,
    "slug_hash" CHAR(64) NOT NULL,
    "slug_prefix" VARCHAR(8) NOT NULL,
    "label_snapshot" VARCHAR(150),
    "snapshot_payload" JSONB NOT NULL,
    "expires_at" TIMESTAMPTZ(3),
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "share_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exports" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "resource_type" "SavedResourceType" NOT NULL,
    "calculation_id" UUID,
    "comparison_id" UUID,
    "format" "ExportFormat" NOT NULL,
    "status" "ExportStatus" NOT NULL DEFAULT 'QUEUED',
    "requested_filename" VARCHAR(150),
    "storage_key" VARCHAR(500),
    "content_type" VARCHAR(100),
    "size_bytes" INTEGER,
    "error_code" VARCHAR(100),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "exports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" VARCHAR(100),
    "country_code" CHAR(2),
    "tax_year" INTEGER,
    "before_summary" JSONB,
    "after_summary" JSONB,
    "correlation_id" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "background_job_metadata" (
    "id" UUID NOT NULL,
    "queue" VARCHAR(100) NOT NULL,
    "job_name" VARCHAR(100) NOT NULL,
    "external_id" VARCHAR(200) NOT NULL,
    "status" "JobStatus" NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error_code" VARCHAR(100),
    "started_at" TIMESTAMPTZ(3),
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "background_job_metadata_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_created_at_idx" ON "users"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_verification_tokens_token_hash_key" ON "email_verification_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "email_verification_tokens_user_id_expires_at_idx" ON "email_verification_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_expires_at_idx" ON "password_reset_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "countries_active_name_idx" ON "countries"("active", "name");

-- CreateIndex
CREATE INDEX "tax_years_country_code_status_year_idx" ON "tax_years"("country_code", "status", "year");

-- CreateIndex
CREATE UNIQUE INDEX "tax_years_country_code_year_rule_version_key" ON "tax_years"("country_code", "year", "rule_version");

-- CreateIndex
CREATE INDEX "tax_brackets_tax_year_id_lower_bound_idx" ON "tax_brackets"("tax_year_id", "lower_bound");

-- CreateIndex
CREATE UNIQUE INDEX "tax_brackets_tax_year_id_sort_order_key" ON "tax_brackets"("tax_year_id", "sort_order");

-- CreateIndex
CREATE INDEX "deduction_rules_tax_year_id_active_sort_order_idx" ON "deduction_rules"("tax_year_id", "active", "sort_order");

-- CreateIndex
CREATE INDEX "exchange_rates_base_currency_target_currency_fetched_at_idx" ON "exchange_rates"("base_currency", "target_currency", "fetched_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "exchange_rates_base_currency_target_currency_fetched_at_key" ON "exchange_rates"("base_currency", "target_currency", "fetched_at");

-- CreateIndex
CREATE INDEX "saved_calculations_user_id_created_at_idx" ON "saved_calculations"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "saved_calculations_user_id_updated_at_idx" ON "saved_calculations"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "saved_comparisons_user_id_created_at_idx" ON "saved_comparisons"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "saved_comparisons_user_id_updated_at_idx" ON "saved_comparisons"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "share_links_slug_hash_key" ON "share_links"("slug_hash");

-- CreateIndex
CREATE INDEX "share_links_user_id_created_at_idx" ON "share_links"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "share_links_expires_at_idx" ON "share_links"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "exports_storage_key_key" ON "exports"("storage_key");

-- CreateIndex
CREATE INDEX "exports_user_id_created_at_idx" ON "exports"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "exports_status_expires_at_idx" ON "exports"("status", "expires_at");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_created_at_idx" ON "audit_logs"("actor_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "background_job_metadata_external_id_key" ON "background_job_metadata"("external_id");

-- CreateIndex
CREATE INDEX "background_job_metadata_queue_status_created_at_idx" ON "background_job_metadata"("queue", "status", "created_at");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_disabled_by_id_fkey" FOREIGN KEY ("disabled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_years" ADD CONSTRAINT "tax_years_country_code_fkey" FOREIGN KEY ("country_code") REFERENCES "countries"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_brackets" ADD CONSTRAINT "tax_brackets_tax_year_id_fkey" FOREIGN KEY ("tax_year_id") REFERENCES "tax_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deduction_rules" ADD CONSTRAINT "deduction_rules_tax_year_id_fkey" FOREIGN KEY ("tax_year_id") REFERENCES "tax_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_calculations" ADD CONSTRAINT "saved_calculations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_calculations" ADD CONSTRAINT "saved_calculations_tax_year_id_fkey" FOREIGN KEY ("tax_year_id") REFERENCES "tax_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_comparisons" ADD CONSTRAINT "saved_comparisons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_comparisons" ADD CONSTRAINT "saved_comparisons_offer_a_tax_year_id_fkey" FOREIGN KEY ("offer_a_tax_year_id") REFERENCES "tax_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_comparisons" ADD CONSTRAINT "saved_comparisons_offer_b_tax_year_id_fkey" FOREIGN KEY ("offer_b_tax_year_id") REFERENCES "tax_years"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_calculation_id_fkey" FOREIGN KEY ("calculation_id") REFERENCES "saved_calculations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_comparison_id_fkey" FOREIGN KEY ("comparison_id") REFERENCES "saved_comparisons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_calculation_id_fkey" FOREIGN KEY ("calculation_id") REFERENCES "saved_calculations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exports" ADD CONSTRAINT "exports_comparison_id_fkey" FOREIGN KEY ("comparison_id") REFERENCES "saved_comparisons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Domain safety constraints that complement Prisma's relational constraints.
ALTER TABLE "tax_years" ADD CONSTRAINT "tax_years_effective_range_check"
  CHECK ("effective_to" IS NULL OR "effective_to" >= "effective_from");
ALTER TABLE "tax_brackets" ADD CONSTRAINT "tax_brackets_bounds_check"
  CHECK ("lower_bound" >= 0 AND ("upper_bound" IS NULL OR "upper_bound" > "lower_bound"));
ALTER TABLE "tax_brackets" ADD CONSTRAINT "tax_brackets_rate_check"
  CHECK ("rate_percent" >= 0 AND "rate_percent" <= 100);
ALTER TABLE "deduction_rules" ADD CONSTRAINT "deduction_rules_values_check"
  CHECK (
    ("cap_amount" IS NULL OR "cap_amount" >= 0) AND
    (
      ("kind" = 'PERCENTAGE' AND "rate_percent" IS NOT NULL AND "rate_percent" >= 0 AND "rate_percent" <= 100 AND "flat_amount" IS NULL) OR
      ("kind" = 'FLAT' AND "flat_amount" IS NOT NULL AND "flat_amount" >= 0 AND "rate_percent" IS NULL)
    )
  );
ALTER TABLE "exchange_rates" ADD CONSTRAINT "exchange_rates_positive_check" CHECK ("rate" > 0);
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_resource_check"
  CHECK (
    ("resource_type" = 'CALCULATION' AND "calculation_id" IS NOT NULL AND "comparison_id" IS NULL) OR
    ("resource_type" = 'COMPARISON' AND "comparison_id" IS NOT NULL AND "calculation_id" IS NULL)
  );
ALTER TABLE "exports" ADD CONSTRAINT "exports_resource_check"
  CHECK (
    ("resource_type" = 'CALCULATION' AND "calculation_id" IS NOT NULL AND "comparison_id" IS NULL) OR
    ("resource_type" = 'COMPARISON' AND "comparison_id" IS NOT NULL AND "calculation_id" IS NULL)
  );
