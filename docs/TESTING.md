# Testing

Run `npm run test:unit`, `npm run test:integration`, `npm run test:e2e`, or `npm run test:coverage`. Unit tests use synthetic tax/rate providers and never call external APIs. CI supplies isolated PostgreSQL and Redis services, applies migrations, and runs format, lint, strict type-check, schema validation, tests, build, OpenAPI checks, security audit, and Docker build.

Financial regression tests cover all salary frequencies, marginal boundaries, deductions/caps, bonuses, paid leave, overtime, commute, expenses, effective values, currency staleness, comparison reasons, and break-even convergence.

The integration contract project constructs the documented controller graph without live
providers. Public e2e tests cross the actual HTTP validation/controller boundary with
deterministic tax and currency fakes. Persistence-heavy flows require the isolated
PostgreSQL and Redis services supplied by CI/Compose; never point tests at production data.

After a clean install, run:

```powershell
$env:DATABASE_URL='postgresql://salary:salary@localhost:5432/salary_test'
npm run quality
npm run test:coverage
npm audit --omit=dev --audit-level=high
```

For the deterministic live infrastructure suite:

```powershell
docker compose up -d --build --wait
docker compose run --rm migrate npm run seed
npm run smoke:live
```

The verified 2026-07-15 run passed 22 suites/98 tests, 21 smoke evidence groups, 94.42%
statement and 85.84% branch coverage, and both audits with zero known vulnerabilities.
It also verified readiness degradation/recovery and graceful API/worker shutdown.

Commands used for the final local verification were:

```powershell
npm ci
npm run quality
npm run test:coverage
npm audit --audit-level=high
npm run audit:prod
docker compose config --quiet
docker compose build
docker compose up -d
docker compose run --rm migrate npx prisma migrate status
docker compose run --rm migrate npm run seed
npm run smoke:live
docker compose stop redis
docker compose start redis
docker compose stop -t 10 api worker
docker compose up -d api worker
```

The empty-database reset used PostgreSQL `DROP DATABASE ... WITH (FORCE)`, recreated
`salary_calculator`, reran `prisma migrate deploy`, checked `prisma migrate status`, and
reran the synthetic development seed. The resulting schema contained 16 tables, 49 indexes,
7 check constraints, 19 foreign keys, and 16 primary keys.

GitHub Actions push run `29404870059` and pull-request run `29404872327` both completed
successfully for commit `e4766a2` on 2026-07-15. Each independently executed the complete
`quality` job, including PostgreSQL/Redis service startup, migration, every test project,
coverage, OpenAPI checks, audit, and Docker image build.
