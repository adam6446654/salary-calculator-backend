# Salary Calculator Backend

NestJS/PostgreSQL/Redis backend for deterministic single-offer calculation and two-offer comparison. It includes versioned tax data, decimal currency conversion, optional accounts, saved work, read-only sharing, queued PDF/CSV exports, audited administration, and operational jobs.

## Local development

1. Install Node.js 22 and Docker with Compose.
2. Copy `.env.example` to `.env` and replace both JWT secrets.
3. Run `docker compose up -d postgres redis`.
4. Run `npm ci`, `npm run prisma:migrate:deploy`, and `npm run seed`.
5. Start the API with `npm run start:dev` and the worker with `npm run start:worker:dev`.

The API uses URI versioning (`/v1/...`); Swagger is available at `/api/docs`. `GET /health`
is a liveness check and `GET /ready` checks PostgreSQL and Redis. Synthetic seed tax data
is deliberately not real and the seed refuses to run in production.

## Commands

- `npm run start:dev` / `npm run start:worker:dev`: API and worker development processes.
- `npm run build`, then `npm start` / `npm run start:worker`: compiled processes.
- `npm run prisma:migrate:deploy`: apply committed migrations; `npm run seed`: development data.
- `npm run test:unit`, `test:integration`, `test:e2e`, `test:coverage`: test projects.
- `npm run quality`: formatting, lint, strict types, Prisma, tests, build, and API contract.
- `npm run openapi:generate`: regenerate the checked-in `openapi.json`.
- `npm run smoke:live`: exercise the running Compose stack across persistence, queues, and APIs.

For a full-stack smoke test, run `docker compose up -d --build --wait`, run
`docker compose run --rm migrate npm run seed`, then `npm run smoke:live`. Stop with
`docker compose down`; add `-v` only when intentionally deleting local database and queue
data.

Google OAuth is disabled unless `GOOGLE_OAUTH_CLIENT_ID` is set. The included adapter validates audience and verified-email claims; expose account linking only after choosing and documenting an explicit linking policy.

See [architecture](docs/ARCHITECTURE.md), [calculation rules](docs/CALCULATION_RULES.md),
[tax engine](docs/TAX_ENGINE.md), [API](docs/API.md), [security](docs/SECURITY.md),
[testing](docs/TESTING.md), [deployment](docs/DEPLOYMENT.md), and
[source traceability](docs/TRACEABILITY.md).

## Product limitations

Tax outputs are estimates for admin-curated published datasets, not filing advice. The backend compares at most two offers and does not provide payroll/HRIS integration, tax filing, household collaboration, or native mobile APIs. Google OAuth account linking is intentionally not exposed until a product-level linking policy is approved.
