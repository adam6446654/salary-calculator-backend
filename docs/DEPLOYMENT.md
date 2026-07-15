# Deployment

Build with `docker build .`. Configure all `.env.example` values through a secrets manager, use managed PostgreSQL/Redis with TLS and backups, run `prisma migrate deploy` as a one-shot release task, then run API and worker replicas separately. The container runs as a non-root user.

Before promotion, verify `/health`, `/ready`, migrations on an empty database, worker queue processing, object-storage permissions, email delivery, currency provider fallback, CORS, cookie Secure behavior, and database backups/restores. Never run the synthetic seed in production.

Back up PostgreSQL before migrations and use provider snapshots plus periodic restore tests.
Redis holds replaceable queue/cache state, but persistent BullMQ data should be drained or
retained across routine worker releases. Use rolling API releases; deploy migration first,
then API, then workers. Roll back application binaries only when the database migration is
backward compatible—otherwise restore using an explicitly tested migration plan.

Production validation requires non-default JWT secrets, HTTPS frontend/CORS origins,
secure cookies, HTTP email, S3-compatible storage, and a currency provider. Keep provider
keys in a secrets manager. Export objects and email previews may contain personal data;
enforce lifecycle policies and least-privilege bucket access.

## Local staging-readiness evidence

On 2026-07-15, the production image and complete Compose topology were verified with Docker
Engine 29.6.1 and Compose 5.3.0. The migration ran twice against freshly empty PostgreSQL 17
databases, all services started, the API ran as `uid=100(app)`, and the deterministic live
suite passed 21 evidence groups. Redis loss changed `/ready` from 200 to the stable 503
`DEPENDENCY_UNAVAILABLE` response, and readiness returned to 200 after recovery. API and
worker both exited 0 under a 10-second graceful stop and restarted successfully.

Local quality evidence is 22 suites/98 tests, 94.42% statement coverage, 85.84% branch
coverage, successful production/Compose builds, and zero vulnerabilities in full and
production-only npm audits. The checked-in GitHub Actions workflow repeats clean install,
migration, tests, coverage, build, OpenAPI, audit, and image-build gates. Its remote result
passed remotely for both push run `29404870059` and pull-request run `29404872327` on
commit `e4766a2`. GitHub emitted a non-blocking warning that the Node 20 runtimes embedded in
`actions/checkout@v4` and `actions/setup-node@v4` are being forced onto Node 24; the workflow's
application toolchain remains explicitly Node.js 22 and every job step passed.
