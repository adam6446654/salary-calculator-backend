# Architecture and Product Decisions

## D-001 — Specification precedence

Sections 13 and 14 of the TDD govern calculations and validation. The final UI/UX
brief governs externally visible system capabilities and states. The feature document
governs product meaning and scope. Valid schemas are reconstructed from field definitions;
the malformed page-11 JSON is not copied.

## D-002 — Financial precision

Core financial arithmetic will use `decimal.js`, never JavaScript binary floating point.
Database money uses fixed `Decimal` columns. Intermediate calculations retain high
precision and values are rounded only at documented API/storage boundaries using
currency minor-unit metadata and deterministic half-up rounding.

## D-003 — Tax data safety

Production seeds contain no invented tax rates. Development and automated tests use
explicit synthetic fixtures marked as non-production. Published datasets require source
metadata, effective dates, review date, version, and validated ordered brackets.

## D-004 — Share and export access

Share creation requires a verified registered account, matching TDD assumption A4 and
the final UI/UX brief. Exports require authentication because the governing goal requires
authorization and controlled downloads; guests can calculate and compare without an
account and receive a clear authentication-required response for persistence actions.

## D-005 — Break-even target

The comparison API computes break-even salary for either offer on request and defaults to
Offer B matching Offer A. The search changes only the selected offer's salary amount while
preserving salary frequency, country, tax year, currency, benefits, costs, and schedule.

## D-006 — Taxability model

Tax years define taxable components and deduction rules define their taxable basis. Base
salary, bonus, commission, employer contribution, and benefit taxability are data-driven,
allowing jurisdiction-specific behavior without controller or calculation-service rates.

## D-007 — Public shared-resource state

Revoked and expired share records are retained until cleanup so the API can return stable,
machine-readable `SHARE_REVOKED` and `SHARE_EXPIRED` states. After cleanup, the same slug
returns `SHARE_UNAVAILABLE` without revealing resource ownership.

## D-008 — Optional Google OAuth

Password authentication is always available. `GoogleOAuthAdapter` remains disabled when
`GOOGLE_OAUTH_CLIENT_ID` is empty and fails closed if called. When enabled it verifies the
ID token with Google's token-info endpoint, checks audience and verified email claims, and
returns a provider-independent identity. Account linking policy must be approved before an
OAuth login route is exposed; this avoids silently merging accounts by email.
