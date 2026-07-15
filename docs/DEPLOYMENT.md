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
