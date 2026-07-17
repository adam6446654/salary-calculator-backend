# Implementation Status

Last updated: 2026-07-17

## Career Operating System additions

Availability controls are implemented on the dedicated feature branch. The authenticated
feature catalogue resolves safe environment defaults, administrator settings, and current
global or user overrides. All fifteen new product areas remain off by default. Administrator
changes are permission checked and written to the existing audit history. Existing salary,
tax, comparison, account, saved work, sharing, and export behavior is not gated.

User consent controls are implemented on their own feature branch. Administrators can
publish a versioned notice for each approved purpose. A user can read the current notice,
grant it explicitly, withdraw it at any time, and inspect their full event history. Grants
and withdrawals are append only, so a later event never rewrites the original decision.

AI assisted mode is implemented as a shared capability on its own feature branch. New AI
features use `AUTO` by default, call OpenAI only after availability and consent checks pass,
validate responses with a strict schema, and fall back to deterministic behavior when a safe
provider call is unavailable. The request ledger stores hashes and operational metadata, not
the user's raw prompt or generated answer.

Provider management is implemented on its own feature branch. Administrators can control
public provider metadata, capabilities, timeouts, daily allowances, and enabled state without
putting credentials in the database. Health observations and usage are append only, and the
OpenAI orchestrator respects the managed enabled state and allowance.

The source provenance catalogue is implemented on its own feature branch. Active sources
show their authority, classification, URL, geography, effective period, freshness, cadence,
and licence information. Public research remains visibly distinct from official data, while
internal review metadata and database identifiers stay out of the public response.

This is an evidence ledger for `TDD.pdf`, `UIUX Brief.docx`, `features_doc.docx`, and
the governing goal. “Implemented” means code and an automated or static verification
exist. Infrastructure and remote CI gates have now been executed successfully.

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
- `npm test`: 22 suites, 98 tests, 0 failures across unit, integration, and e2e projects;
  `--detectOpenHandles` also exits cleanly.
- `npm run build`, `npm run openapi:generate`, `npm run openapi:check`: passed.
- `npm run format:check`, `npx prisma validate`: passed.
- `npm audit` and `npm audit --omit=dev`: 0 vulnerabilities.
- Financial target coverage: 94.42% statements, 85.84% branches, 96.66% functions,
  95.33% lines overall; calculation 87.09%, comparison 93.33%, and combined tax files
  83.33% branch coverage.

## Executed infrastructure verification

- [x] Applied `0001_initial` to an empty PostgreSQL 17 database, verified migration status,
      seeded synthetic data, dropped/recreated the database, and repeated successfully.
- [x] Built the Node 22 Alpine image and ran PostgreSQL, Redis, migration, storage init,
      API, worker, and deterministic currency fixture services through Compose.
- [x] Confirmed the API runs non-root (`uid=100(app)`), the API is healthy, the worker
      remains running, and migration/initialization one-shots exit successfully.
- [x] Verified live `/health`, `/ready`, and OpenAPI; a Redis outage returned the stable
      `DEPENDENCY_UNAVAILABLE` 503 response and readiness recovered 200 to 503 to 200.
- [x] Ran `npm run smoke:live`: 21 evidence groups covering calculations, auth, saved work,
      sharing, PDF/CSV exports, admin flows, cleanup jobs, password reset, and logout.
- [x] Gracefully stopped API and worker; both exited 0, restarted, and became healthy/running.

Docker Desktop 4.82, Engine 29.6.1, and Compose 5.3.0 were used on this Windows host. CI is
configured to repeat migration, test, audit, and image-build gates after push.

## Remote CI evidence

- Private repository: `adam6446654/salary-calculator-backend`; default branch `main`.
- Draft PR #1 targets `main` from `verification/infrastructure-gates`.
- After correcting the missing CI-only `EMAIL_FROM` configuration, push run `29404870059`
  and pull-request run `29404872327` both passed on commit `e4766a2`.
- Each green `quality` job ran clean install, format, lint, strict types, Prisma validation
  and migration, unit/integration/e2e tests, coverage, build, OpenAPI generation/drift,
  production dependency audit, and production Docker image build.
- Non-blocking warning: GitHub currently forces the Node 20-based `actions/checkout@v4`
  and `actions/setup-node@v4` runtimes onto Node 24 due to platform deprecation. Application
  tests and the configured Node.js 22 toolchain are unaffected.
