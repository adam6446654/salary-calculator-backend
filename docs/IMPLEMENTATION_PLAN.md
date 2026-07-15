# Implementation Plan

1. Establish strict NestJS/TypeScript tooling, configuration validation, common API
   contracts, structured logging, OpenAPI generation, Prisma, Docker, and CI.
2. Implement pure decimal domain services for salary normalization, time/cost accounting,
   tax/deductions, currency conversion, offer calculation, comparison, deterministic
   summary reasons, and bounded break-even solving. Prove each rule with unit tests.
3. Add PostgreSQL repositories and reference-data APIs, migrations, synthetic dev/test
   seeds, Redis caching, and isolated integration tests.
4. Add complete authentication and authorization: password hashing, short-lived access
   JWTs, rotating hashed refresh tokens with family reuse detection, verification/reset
   tokens, secure cookies, account state, RBAC, and ownership enforcement.
5. Add saved-work CRUD and server-side recalculation, immutable input/result snapshots,
   stale-assumption detection, sanitized share links, exports, storage adapters, and email.
6. Add admin country/tax-year/bracket/deduction lifecycle APIs, safe CSV preview/import,
   publication transactions, audit logs, admin overview, and user administration.
7. Add BullMQ workers and schedules for currency/email/export/cleanup, retry and failed-job
   behavior, health/readiness, graceful shutdown, rate limits, and security hardening.
8. Finish the documentation set and execute every clean-install, schema, migration, test,
   contract, coverage, build, Docker, worker, health, and end-to-end smoke gate. Record
   exact evidence and map every source requirement to code and tests.
