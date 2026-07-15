# API

All application endpoints are versioned under `/v1`. Public groups are calculations, comparisons, tax reference, shared results, health, and readiness. Protected groups are auth account actions, saved work, share management, exports, and all admin routes. Swagger is served at `/api/docs`; `npm run openapi:generate` emits `openapi.json`.

The generated contract covers all 61 operations with typed request/success/error schemas,
examples and limits, upload and binary-download media types, pagination parameters, and
bearer/cookie security requirements. `npm run openapi:check` fails for missing route groups,
success bodies, core schemas, or empty object components.

Decimal financial inputs accept strings and JSON numbers, normalize immediately to decimal, and return money as decimal strings. Errors contain `statusCode`, stable `code`, safe `message`, `correlationId`, `path`, `timestamp`, and optional field errors.

Export APIs return a sanitized view and never expose account IDs or internal storage keys;
downloads remain owner-authorized streams. Admin user and audit lists and saved-work lists
use `{ items, total, page, pageSize }` envelopes.
