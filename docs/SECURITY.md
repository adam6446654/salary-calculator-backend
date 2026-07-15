# Security Checklist

- Strict DTO allow-listing and unknown-field rejection
- Argon2id passwords; only hashed refresh/verification/reset tokens persisted
- Short-lived access JWTs and rotating refresh JWT families with replay revocation
- HttpOnly, Secure-in-production, SameSite=Strict refresh cookie
- Generic password-reset response; single-use expiring action tokens
- Global authentication, RBAC, ownership enforcement, and admin self-disable protection
- Helmet, explicit CORS, correlation IDs, request throttling, body/upload limits
- Prisma parameterization; no concatenated SQL
- Random share slugs stored only as SHA-256 hashes; read-only sanitized payloads
- Owner-only exports, isolated storage paths, expiry cleanup, sanitized filenames
- CSV size/type/parser limits, formula rejection, whole-file validation, transaction import
- Structured log redaction for credentials, cookies, tokens, and secrets
- PII-free worker lifecycle logs; local email previews use hash-keyed create-once files and
  never log recipient, subject, or body
- Stable Prisma conflict/not-found mapping without table, index, or query details
- Startup secret length validation; no production secret defaults
- Admin audit records with redacted summaries and correlation IDs
- Graceful shutdown and bounded database/Redis/provider behavior

Run `npm audit --omit=dev --audit-level=high` and resolve or document every high/critical finding before deployment.
