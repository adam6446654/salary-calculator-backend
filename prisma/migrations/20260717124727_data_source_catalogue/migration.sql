-- CreateEnum
CREATE TYPE "DataSourceKind" AS ENUM ('OFFICIAL', 'LICENSED_PROVIDER', 'PUBLIC_RESEARCH', 'USER_PROVIDED', 'PLATFORM_DERIVED');

-- CreateTable
CREATE TABLE "data_sources" (
    "id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "kind" "DataSourceKind" NOT NULL,
    "authority" VARCHAR(200) NOT NULL,
    "source_url" VARCHAR(1000),
    "license_name" VARCHAR(200),
    "license_url" VARCHAR(1000),
    "geographies" TEXT[],
    "effective_from" DATE,
    "effective_to" DATE,
    "refresh_cadence" VARCHAR(100),
    "last_checked_at" TIMESTAMPTZ(3),
    "active" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "data_sources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "data_sources_key_key" ON "data_sources"("key");

-- CreateIndex
CREATE INDEX "data_sources_kind_active_idx" ON "data_sources"("kind", "active");
