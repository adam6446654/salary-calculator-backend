# Source Traceability

The corrected TDD sections 13–14 govern formulas and technical behavior. The UI/UX brief
governs observable flows, and the features document governs product meaning.

| Source requirement                                                  | Implementation                                                            | Automated evidence                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------- |
| TDD: frequency normalization, compensation, time/cost and precision | `calculation.service.ts`, `decimal.ts`, offer DTOs                        | `calculation.service.spec.ts`, `public.e2e-spec.ts`            |
| TDD: marginal tax, taxability, deductions/caps, versioning          | `tax-engine.service.ts`, validator, Prisma tax models                     | `tax-engine.service.spec.ts`, `tax-import.service.spec.ts`     |
| TDD: currency freshness and safe fallback                           | `currency.service.ts`, Prisma rate repository, refresh service            | `currency.service.spec.ts`, maintenance tests                  |
| TDD: comparison deltas, reasons and break-even                      | `comparison.service.ts` and result DTOs                                   | `comparison.service.spec.ts`, guest comparison e2e             |
| TDD: PostgreSQL/Redis/jobs/operations                               | Prisma schema/migration, BullMQ modules, health, Docker/Compose           | maintenance tests, schema validation, CI migration/image steps |
| TDD: security and API conventions                                   | auth/role guards, filter, middleware, bootstrap, environment schema       | auth tests, validation e2e, OpenAPI contract test              |
| UI/UX: guest single-offer calculator                                | `POST /v1/calculations`                                                   | complete HTTP flow in `public.e2e-spec.ts`                     |
| UI/UX: two-offer comparison and explainable summary                 | `POST /v1/comparisons`                                                    | comparison unit and e2e tests                                  |
| UI/UX: sign-up, sign-in, verification, recovery and session         | `/v1/auth/*`, `/v1/users/me`                                              | `auth.service.spec.ts`                                         |
| UI/UX: saved results, rename/reopen/delete/recalculate              | `/v1/saved-calculations/*`, `/v1/saved-comparisons/*`                     | `saved-work.service.spec.ts`                                   |
| UI/UX: share status, public read-only result and expiry             | `/v1/share-links/*`, `/v1/shared/:slug`                                   | `sharing.service.spec.ts`                                      |
| UI/UX: PDF/CSV generation and download status                       | `/v1/exports/*`, export worker/renderers                                  | renderer and processor tests                                   |
| UI/UX: admin country/tax year/data/user screens                     | `/v1/admin/*`                                                             | admin service and CSV import tests                             |
| Features: optional accounts without blocking guests                 | public calculator/comparison plus protected saved work                    | guest e2e and global guard setup                               |
| Features: immutable history with current-assumption recalculation   | original and recalculated JSON columns; immutable share snapshot          | saved-work and sharing tests                                   |
| Features: auditable, curated tax data                               | provenance/status fields, draft immutability, audit logs                  | admin publication/import tests                                 |
| Features: replaceable external providers                            | currency HTTP adapter, email local/HTTP adapters, local/S3 storage        | provider-free unit tests and environment validation            |
| Career OS: controlled release of every new product area             | feature catalogue, environment defaults, administrator and user overrides | feature flag service tests, OpenAPI contract and migration     |
| Career OS: purpose specific, versioned and withdrawable consent     | current notices, append only user events and administrator publication    | consent service tests, OpenAPI contract and migration          |
| Career OS: safe OpenAI assisted execution with automatic mode       | Responses API, Structured Outputs, consent and availability gates         | AI orchestrator tests, schema validation and migration         |
| Career OS: provider controls without stored credentials             | provider configuration, health observations and aggregate usage           | provider service tests, OpenAPI contract and migration         |
| Career OS: visible provenance and honest public research labels     | public source catalogue and audited administrator source lifecycle        | source service tests, OpenAPI contract and migration           |

Exact route schemas and error contracts are generated in `openapi.json`. Detailed formula
definitions are in `CALCULATION_RULES.md`; operational evidence is in
`IMPLEMENTATION_STATUS.md`.

The 2026-07-15 Compose verification additionally exercised every product flow above against
live PostgreSQL/Redis, real API and worker processes, queued exports/email/maintenance work,
dependency outage recovery, and graceful shutdown through `scripts/live-smoke.ts`.
