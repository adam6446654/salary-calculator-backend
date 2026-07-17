-- CreateEnum
CREATE TYPE "ProviderKind" AS ENUM ('OPENAI', 'COMPANY_REGISTRY', 'WAGE', 'COST_OF_LIVING', 'JOBS', 'LEARNING', 'STORAGE', 'EMAIL', 'CURRENCY', 'OTHER');

-- CreateEnum
CREATE TYPE "ProviderHealthStatus" AS ENUM ('UNKNOWN', 'HEALTHY', 'DEGRADED', 'UNAVAILABLE', 'MISCONFIGURED');

-- AlterTable
ALTER TABLE "ai_requests" ADD COLUMN     "provider_configuration_id" UUID;

-- CreateTable
CREATE TABLE "provider_configurations" (
    "id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "kind" "ProviderKind" NOT NULL,
    "display_name" VARCHAR(150) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "capabilities" TEXT[],
    "timeout_ms" INTEGER,
    "daily_request_limit" INTEGER,
    "public_metadata" JSONB,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "provider_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_health" (
    "id" UUID NOT NULL,
    "provider_configuration_id" UUID NOT NULL,
    "status" "ProviderHealthStatus" NOT NULL,
    "latency_ms" INTEGER,
    "error_code" VARCHAR(100),
    "checked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_health_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_usage_events" (
    "id" UUID NOT NULL,
    "provider_configuration_id" UUID NOT NULL,
    "user_id" UUID,
    "capability" VARCHAR(100) NOT NULL,
    "provider_request_id" VARCHAR(255),
    "input_units" INTEGER,
    "output_units" INTEGER,
    "estimated_cost_usd" DECIMAL(18,8),
    "outcome" VARCHAR(50) NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "provider_usage_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "provider_configurations_key_key" ON "provider_configurations"("key");

-- CreateIndex
CREATE INDEX "provider_configurations_kind_enabled_idx" ON "provider_configurations"("kind", "enabled");

-- CreateIndex
CREATE INDEX "provider_health_provider_configuration_id_checked_at_idx" ON "provider_health"("provider_configuration_id", "checked_at" DESC);

-- CreateIndex
CREATE INDEX "provider_usage_events_provider_configuration_id_occurred_at_idx" ON "provider_usage_events"("provider_configuration_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "provider_usage_events_user_id_occurred_at_idx" ON "provider_usage_events"("user_id", "occurred_at" DESC);

-- AddForeignKey
ALTER TABLE "ai_requests" ADD CONSTRAINT "ai_requests_provider_configuration_id_fkey" FOREIGN KEY ("provider_configuration_id") REFERENCES "provider_configurations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_configurations" ADD CONSTRAINT "provider_configurations_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_health" ADD CONSTRAINT "provider_health_provider_configuration_id_fkey" FOREIGN KEY ("provider_configuration_id") REFERENCES "provider_configurations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_usage_events" ADD CONSTRAINT "provider_usage_events_provider_configuration_id_fkey" FOREIGN KEY ("provider_configuration_id") REFERENCES "provider_configurations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_usage_events" ADD CONSTRAINT "provider_usage_events_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
