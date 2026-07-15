# Implementation Status

Last updated: 2026-07-15

This is an evidence ledger for `TDD.pdf`, `UIUX Brief.docx`, `features_doc.docx`, and
the governing goal. “Implemented” means code and an automated or static verification
exist. Infrastructure gates remain open until they are executed on a host with Docker.

## Implemented and locally verified

- [x] Strict NestJS/TypeScript application, validated environment, URI-versioned API,
      stable errors, correlation IDs, Pino redaction, OpenAPI, and CI workflow.
- [x] Prisma PostgreSQL schema, initial migration, indexes, relational/check constraints,
      and production-safe synthetic development seed.
- [x] Deterministic decimal offer calculation for all five frequencies, additional pay,
      benefits/contributions, leave, overtime, commute, expenses, compensation, adjusted
      value, and gross/net effective hourly values.
- [x] Versioned data-driven marginal tax engine with taxability, brackets, deductions,
      caps, dataset validation, provenance, and publication controls.
- [x] Currency direct/inverse/same-currency paths, metadata and stale/LKG behavior;
      two-offer comparison, reason codes, deltas, and bounded break-even solving.
- [x] Registration, login/logout, rotating hashed refresh tokens, replay-family revocation,
      verification/resend, reset/change-password invalidation, terms acceptance, disabled
      accounts, ownership, RBAC, and self-disable protection.
- [x] Saved calculation/comparison CRUD, immutable original input/result snapshots,
      separately stored recalculation results, pagination/search/sort, and stale assumptions.
- [x] Immutable sanitized share snapshots with verification, hashed slugs, expiry,
      revocation, regeneration, status listing, and notification queueing.
- [x] Queued PDF/CSV exports, formula-safe CSV, authorization, retry/idempotency states,
      controlled download, local/S3 adapters, and expiry cleanup.
- [x] Admin country/tax-year/bracket/deduction/user APIs, lifecycle validation, duplication,
      safe CSV preview/transactional import, audit history, overview, and user controls.
- [x] BullMQ currency/email/export/cleanup jobs with retry/backoff/idempotency; separate API
      and worker entry points; health/readiness; graceful shutdown; Helmet/CORS/body/upload
      limits, throttling, safe errors, and dependency timeouts.
- [x] Required documentation and `.env.example`; generated `openapi.json`; no unfinished
      production markers or placeholders; zero known npm vulnerabilities.
- [x] All 61 OpenAPI operations have success schemas (or explicit 204 responses), stable
      error schemas, typed request components, pagination parameters, upload/binary content,
      and bearer/cookie security declarations; empty object schemas fail the contract gate.

## Executed evidence

- `npm ci`: passed from a clean dependency tree; Prisma client now generates in
  `postinstall`; 875 packages audited, 0 vulnerabilities.
- `npm run lint`, `npm run typecheck`: passed with zero warnings/errors.
- `npm test`: 21 suites, 97 tests, 0 failures across unit, integration, and e2e projects;
  `--detectOpenHandles` also exits cleanly.
- `npm run build`, `npm run openapi:generate`, `npm run openapi:check`: passed.
- `npm run format:check`, `npx prisma validate`: passed.
- `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities.
- Financial target coverage: 94.42% statements, 85.84% branches, 96.66% functions,
  95.33% lines overall; calculation 87.09%, comparison 93.33%, and combined tax files
  83.33% branch coverage.

## Infrastructure verification still required

- [ ] Apply `0001_initial` to a genuinely empty PostgreSQL database.
- [ ] Build the Docker image and run the full Compose stack.
- [ ] Start real API and worker processes against PostgreSQL and Redis.
- [ ] Exercise live `/health` and `/ready` dependency checks.
- [ ] Run database-backed save/share/export/admin and background-job smoke flows.
- [ ] Follow the README Docker workflow end-to-end on a clean Docker-capable host.

These are not marked complete on this Windows host because Docker, Podman, PostgreSQL,
Redis, and their CLIs are absent. CI is configured to perform migration and image-build
gates when the project is placed in a Git repository and pushed.
