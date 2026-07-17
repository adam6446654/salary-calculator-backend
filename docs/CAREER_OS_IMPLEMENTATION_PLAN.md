# Career Operating System implementation plan

## Purpose and status

This document is the design gate for expanding the existing Salary Calculator and Offer
Comparison backend into a candidate first Career Operating System. The expansion remains a
modular NestJS monolith. It preserves the existing financial engines, authentication,
persistence, sharing, exports, administration, queues, and infrastructure.

Planning baseline: commit `1896c1b` on 17 July 2026.

The baseline audit passed formatting, linting, strict type checking, Prisma validation,
22 test suites with 98 tests, the production build, OpenAPI drift checks, and full and
production dependency audits. Coverage was 94.42 percent statements and 85.84 percent
branches. The Compose topology built and started, migrations were current, the API and
worker were healthy, and an isolated rerun passed all 21 live smoke groups.

The source TDD, UI and UX brief, and feature document referenced by the existing evidence
ledger are not stored in this repository. The checked in architecture, decisions,
calculation rules, OpenAPI document, traceability, and implementation status are therefore
the available repository authority. Any later conflict with the missing source documents
must be resolved before the affected contract is released.

## Architecture audit

### Current architecture

The application is one NestJS codebase with separate API and worker entry points.

```text
HTTP request
  -> correlation ID, rate limit, authentication and role guards
  -> controller and strict DTO validation
  -> application or deterministic domain service
  -> Prisma repository or provider interface
  -> PostgreSQL, Redis and BullMQ, object storage, email, or currency provider
  -> stable DTO and OpenAPI response
```

PostgreSQL is authoritative. Redis contains replaceable queues and cache state. BullMQ
handles exports, email, currency refresh, and cleanup. Provider boundaries already exist
for tax datasets, currency rates, email, and object storage. Pino logging redacts known
credentials and the global exception filter produces safe errors.

### Current dependency map

| Area           | Depends on                                | Reusable extension point                                     |
| -------------- | ----------------------------------------- | ------------------------------------------------------------ |
| Calculation    | Tax engine, decimal helpers               | Keep as the financial calculation authority                  |
| Comparison     | Calculation, currency                     | Extend with separate multi offer orchestration               |
| Tax engine     | Prisma tax repository, validator          | Reuse effective data and provenance patterns                 |
| Currency       | Provider response, Prisma rate repository | Reuse timeout, freshness, inverse and fallback behavior      |
| Authentication | Prisma, JWT, email                        | Reuse guards, ownership identity and token invalidation      |
| Saved work     | Calculation and comparison                | Generalize patterns without changing existing snapshots      |
| Sharing        | Saved work, email                         | Reuse immutable snapshots only for explicitly shareable data |
| Exports        | BullMQ, renderer, storage                 | Reuse owner controlled job and download patterns             |
| Administration | Prisma, audit, tax validation             | Extend with granular permissions before new admin writes     |
| Jobs           | BullMQ, storage, currency                 | Add queues by domain with bounded retries and idempotency    |
| Runtime        | Config, Pino, throttling, Prisma          | Add feature, consent and provider guards here                |

### Protected code

The existing calculation, tax, currency, comparison, authentication, saved work, sharing,
export, administration, and infrastructure behavior remains protected. New domains may
call these services but must not duplicate their formulas or silently change their public
contracts. Existing routes remain backward compatible.

## Proposed architecture

New domains follow one dependency direction:

```text
Controller
  -> DTO validation
  -> feature flag, authentication, ownership and consent checks
  -> domain service
  -> repository or provider adapter
  -> queue for long work
  -> stable response DTO
```

Cross domain reads go through narrow application services. Controllers never call Prisma
or external providers directly. Deterministic services never depend on OpenAI. AI may
explain verified results after deterministic work finishes.

The independently deployable tools in `neenja-ai-tools` remain responsible for bounded AI
or document processing such as job scam explanations, negotiation wording, contract
explanations, payslip explanations, CV analysis, and future writing tools. This backend
owns users, consent, files, persistence, calculations, authoritative data, and orchestration.
An `AiToolProvider` adapter will call those tools through stable versioned contracts.

## Module boundaries

### Foundation modules

`FeatureFlagsModule` resolves environment defaults and audited administrator overrides.
Incomplete external data features are disabled by default.

`ConsentModule` records versioned grants, withdrawal, purpose, scope, and evidence. A
consent guard must run before any document, AI, audio, recommendation, analytics, email,
recruiter visibility, research, or affiliate operation.

`DataGovernanceModule` handles export, correction, retention, hard deletion workflows,
integration revocation, and deletion job evidence.

`ProviderManagementModule` defines provider configuration, health, rate limits, source
metadata, cost events, and safe failure states. Secrets remain outside the database.

`DocumentsModule` owns signed uploads, metadata, ownership, type and size validation,
malware scan state, retention, secure deletion, download audit, and processing jobs.

`AiOrchestrationModule` owns server side provider selection, prompt versions, structured
schemas, token and cost limits, safe retries, redaction, evaluations, and tool allowlists.
It cannot calculate or override protected financial or legal facts.

`DataSourcesModule` standardizes source name, source URL, authority type, geographic scope,
effective dates, retrieved time, review time, freshness, license, and confidence.

### Product modules

Product modules are introduced only in their approved phase. Related concerns can share a
module when this keeps ownership clear. Empty controllers and placeholder models do not
count as implementation.

## Feature mapping

The endpoint groups below are proposed `/v1` contracts. Final DTOs and response examples
must be added to OpenAPI before a feature is enabled.

| Feature                         | Module and database entities                                                                                                                                                         | API and jobs                                                                                | External data and AI                                                                       | Security and required tests                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Feature flags                   | `FeatureFlagsModule`; `FeatureFlag`, `FeatureFlagOverride`                                                                                                                           | `GET /features`; admin flag CRUD; cache refresh job                                         | No AI                                                                                      | Public values only; admin RBAC, audit, precedence, disabled response tests                                             |
| Consent and governance          | `ConsentModule`, `DataGovernanceModule`; `ConsentRecord`, `ConsentVersion`, `DataSubjectRequest`                                                                                     | Consent grant, list, withdraw; export and deletion requests; deletion worker                | No AI                                                                                      | Owner only, purpose checks, withdrawal, deletion, audit and replay tests                                               |
| Provider management             | `ProviderManagementModule`; `ProviderConfiguration`, `ProviderHealth`, `ProviderUsageEvent`                                                                                          | Admin provider metadata and health; probe and freshness jobs                                | Registry, wage, location, AI, parser, speech, email adapters                               | Secrets excluded, granular RBAC, timeout, rate limit, circuit and mock contract tests                                  |
| Documents and CV parsing        | `DocumentsModule`; `Document`, `DocumentVersion`, `DocumentProcessingJob`, `DocumentAccessLog`, `CvParseSuggestion`                                                                  | Signed upload, confirm, status, download, delete, parse review; scan, parse and delete jobs | S3 compatible storage, malware scanner, parser, optional vision                            | Ownership, consent, MIME and magic bytes, filename, size, malware, retention, idempotency and correction tests         |
| Employer verification           | `EmployerVerificationModule`; `Employer`, `EmployerRegistryRecord`, `EmployerVerification`                                                                                           | Search, verification detail and refresh; registry lookup job                                | Official registry adapters; optional cited public research cannot change registry facts    | SSRF allowlist, source freshness, no match wording, rate limit, provider and confidence tests                          |
| Job safety                      | `JobSafetyModule`; `JobSafetyAssessment`, `JobSafetyIndicator`, `JobSourceEvidence`                                                                                                  | Assess text or approved URL, list and delete; optional research job                         | Deterministic indicators, registry result, domain data, grounded AI explanation            | Untrusted text isolation, no fraud declaration, URL allowlist, PII redaction, injection and grounding tests            |
| Wage compliance                 | `WageComplianceModule`; `WageRule`, `WageRuleVersion`, `WageAssessment`                                                                                                              | Assess wage; admin rule lifecycle and import                                                | Official approved wage datasets only; AI may explain but never calculate                   | Effective date overlap, jurisdiction, age bands, decimal boundaries, source and legal disclaimer tests                 |
| Cost of living                  | `CostOfLivingModule`; `Location`, `CostOfLivingDataset`, `CostOfLivingItem`, `CostOfLivingAssessment`                                                                                | Search locations, estimate, override actuals; dataset import and freshness jobs             | Licensed, official, community and user entered sources                                     | Geographic labeling, provenance, freshness, ownership, range and custom value tests                                    |
| Disposable income               | `CostOfLivingModule`; `DisposableIncomeAssessment`                                                                                                                                   | Calculate disposable income and sensitivity                                                 | Existing salary result plus verified living cost inputs; no AI calculation                 | Decimal, zero, negative buffer, source propagation and ownership tests                                                 |
| Relocation                      | `RelocationModule`; `RelocationAssessment`, `RelocationScenario`                                                                                                                     | Create, compare, list and delete; currency refresh as needed                                | Currency and cost datasets; AI may explain verified scenarios                              | Decimal, one time costs, household changes, scenarios, stale source and owner tests                                    |
| Total rewards                   | `TotalRewardsModule`; `Offer`, `TotalRewardItem`                                                                                                                                     | Offer reward CRUD and calculation                                                           | Existing calculation and tax services; no AI arithmetic                                    | Monetary and percentage boundaries, tax metadata, assumptions and ownership tests                                      |
| Equity                          | `EquityModule`; `EquityGrant`, `VestingSchedule`, `EquityScenario`                                                                                                                   | Grant and scenario CRUD, deterministic projections                                          | User supplied or approved market assumptions only                                          | Vesting boundaries, cliff, dilution, strike, tax assumptions, uncertainty and owner tests                              |
| Multi offer comparison          | `MultiOfferModule`; `Offer`, `OfferComparison`, `OfferComparisonItem`                                                                                                                | Compare three or more offers; save, reorder and delete                                      | Existing calculation, currency, cost, rewards and equity services                          | Stable ordering, decimal deltas, mixed jurisdictions, assumptions and owner tests                                      |
| Negotiation playbook            | `NegotiationModule`; `NegotiationPlan`, `GeneratedDocument`                                                                                                                          | Create plan, regenerate wording, delete                                                     | Verified offer results and OpenAI writing tool                                             | AI consent, private minimum exclusion, fact grounding, injection, no auto send and fallback tests                      |
| Contractor and work arrangement | `ContractorComparisonModule`, `WorkArrangementModule`; `WorkArrangementScenario`                                                                                                     | Deterministic comparison endpoints                                                          | Existing tax, currency, time, costs and benefits                                           | Break even, unpaid time, gaps, overhead, four day week and boundary tests                                              |
| Career profile                  | `CareerProfileModule`; `CareerProfile`, `EmploymentExperience`, `Education`, `Certification`, `Project`, `Language`, `CareerPreference`, `ProfileVersion`, `ProfileChangeSuggestion` | Profile CRUD, versions, completeness, suggestions, accept or reject, export and delete      | Parser and AI suggestions only                                                             | Ownership, field privacy, consent, optimistic concurrency, suggestion confirmation and deletion tests                  |
| CV versions                     | `CvBuilderModule`; `CvVersion`, `CvSection`, `GeneratedDocument`                                                                                                                     | Create, clone, update, compare, export and set primary                                      | OpenAI rewriting from confirmed facts only                                                 | No invented facts, user acceptance, version history, ownership and injection tests                                     |
| Application tracker             | `ApplicationsModule`; `JobApplication`, `ApplicationStage`, `ApplicationStatusHistory`, `ApplicationContact`, `ApplicationReminder`                                                  | CRUD, filtering, Kanban reorder, status transitions, bulk updates                           | Optional provider links, no AI required                                                    | Ownership, pagination, concurrency, transition history, attachment access and bulk safety tests                        |
| Job clipper                     | Browser package plus `JobIngestionModule`; `JobPosting`, `JobSource`                                                                                                                 | Save reviewed clip, duplicate check                                                         | Approved site adapters and user supplied pages                                             | Minimal permissions, token handling, no history collection, allowlist and extraction tests                             |
| Controlled autofill             | Browser package plus `ApplicationsModule`; `AutofillProfile`, `FieldMappingRule`                                                                                                     | Fetch selected values and record review                                                     | No AI unless mapping suggestion is non authoritative                                       | Explicit initiation, no submit, no protected fields, no CAPTCHA, permission and mapping tests                          |
| ATS analysis                    | `AtsAnalysisModule`; `AtsAnalysis`, `AtsScoreVersion`, `AtsEvidence`                                                                                                                 | Analyze CV against job, history and delete                                                  | Deterministic overlap plus embeddings or grounded AI for semantics                         | Candidate only, score version, no guarantee, no unsupported claims, isolation and injection tests                      |
| Application writing             | `ApplicationWritingModule`; `GeneratedDocument`, `AiRequest`, `AiPromptVersion`                                                                                                      | Generate, regenerate, edit metadata and delete                                              | OpenAI Responses API and strict structured output from confirmed profile, CV and job facts | AI consent, provenance, no invented claims, no auto send, token limit and fallback tests                               |
| Professional brand              | `ProfessionalBrandModule`; `GeneratedDocument`                                                                                                                                       | Generate profile text and consistency report                                                | OpenAI grounded in confirmed profile                                                       | Ownership, consent, source facts, no external profile write and deletion tests                                         |
| Skills inventory                | `SkillsModule`; `Skill`, `ProfileSkill`, `SkillEvidence`, `TaxonomyMapping`                                                                                                          | Skill CRUD, normalize suggestion, confirm and reject                                        | Approved O*NET or ESCO adapter; embeddings may suggest mappings                            | Taxonomy license and version, user confirmation, sensitive inference prohibition and tests                             |
| Skills gap                      | `SkillsModule`; `SkillsGapAnalysis`, `SkillGapItem`, `RecommendationFeedback`                                                                                                        | Compare job, set, occupation or path; feedback                                              | Deterministic required skill matches plus semantic assistance                              | Evidence, not all keywords are gaps, feedback ownership, model grounding and tests                                     |
| Learning roadmap                | `LearningModule`; `LearningResource`, `LearningPlan`, `LearningPlanItem`, `LearningProgress`                                                                                         | Plan CRUD, progress and reminders                                                           | Course adapters and approved retrieval; AI may order verified resources                    | Affiliate disclosure, organic ranking independence, consent, source freshness and ranking tests                        |
| Career recommendation           | `CareerRecommendationModule`; `CareerRecommendation`, `RecommendationFeedback`                                                                                                       | Generate, explain, reject and delete                                                        | Occupation taxonomy, verified salary sources, embeddings and grounded AI                   | No protected traits, evidence and confidence, feedback, consent and isolation tests                                    |
| Job recommendation              | `JobRecommendationModule`; `JobRecommendation`, `JobPosting`, `RecommendationFeedback`                                                                                               | Feed, explain, save and reject; ingestion and expiry jobs                                   | Licensed listing sources, safety, wage and cost services                                   | No prohibited scraping, sponsorship disclosure, freshness, duplicate and ranking tests                                 |
| Interview preparation           | `InterviewPreparationModule`; `Interview`, `InterviewQuestion`, `InterviewAnswer`                                                                                                    | Workspace, questions, saved answers and reflection                                          | OpenAI grounded in selected job and confirmed CV                                           | Consent, prompt injection, no invented experience, ownership and deletion tests                                        |
| Voice mock interview            | `MockInterviewModule`; `MockInterview`, `InterviewRecording`, `InterviewTranscript`                                                                                                  | Signed recording upload, transcribe, analyze, playback and delete; transcription job        | Approved speech to text; optional Realtime only for practice                               | Audio consent, private default, retention, no emotion or biometric inference and deletion tests                        |
| Long term earnings              | `EarningsProjectionModule`; `EarningsProjection`, `EarningsScenario`                                                                                                                 | Deterministic scenario CRUD                                                                 | Existing financial services and user assumptions                                           | Decimal compounding, inflation, vesting, bounds, uncertainty and owner tests                                           |
| Contract analysis               | `ContractAnalysisModule`; `ContractAnalysis`, `ContractTerm`, `Document`                                                                                                             | Submit approved document, review extraction, compare and delete; extraction job             | Document pipeline and grounded OpenAI explanation                                          | Document consent, no legal conclusion, source pages, injection, number grounding and deletion tests                    |
| Payslip analysis                | `PayslipModule`; `Payslip`, `PayslipLineItem`, `PayslipAnalysis`                                                                                                                     | Structured entry or approved upload, compare periods and delete; extraction job             | Deterministic reconciliation and grounded OpenAI explanation                               | Financial authority separation, PII redaction, no wrongdoing claim, number grounding and owner tests                   |
| Workplace calculators           | `WorkplaceUtilitiesModule`; optional saved `WorkplaceCalculation`                                                                                                                    | Versioned calculation endpoints                                                             | Approved jurisdiction rules where required                                                 | Decimal boundaries, effective dates, sources, legal limitations and regression tests                                   |
| Career journal                  | `CareerJournalModule`; `CareerJournalEntry`, `Accomplishment`, `GeneratedDocument`                                                                                                   | Private CRUD, reminders and optional generation                                             | OpenAI rewrites confirmed entries                                                          | Private default, no invented metrics, consent, attachment access, history and deletion tests                           |
| Career planning and performance | `CareerPlanningModule`, `PerformanceReviewModule`; `CareerGoal`, `GoalProgress`, `PerformanceReview`                                                                                 | Goal and review CRUD, summaries and exports                                                 | Grounded AI recommendations and writing                                                    | Ownership, no guarantees, no invented evidence, consent and version tests                                              |
| Conversational assistant        | `AiOrchestrationModule`; `Conversation`, `AiRequest`, `AiToolCall`, `AiEvaluation`                                                                                                   | Message, tool confirmation, feedback and delete                                             | OpenAI Responses API, strict function calling and tool allowlist                           | Per tool consent, validated arguments, no direct protected calculations, injection, isolation, cost and fallback tests |
| Notifications                   | `NotificationsModule`; `Notification`, `NotificationPreference`, `DeliveryAttempt`                                                                                                   | In app list and preferences; BullMQ delivery jobs                                           | Email adapter and future push adapter                                                      | Opt in, idempotency, quiet periods, PII safe logs, retry and ownership tests                                           |
| Career analytics                | `CareerAnalyticsModule`; derived aggregates and `AnalyticsSnapshot`                                                                                                                  | Owner dashboard and export; aggregation job                                                 | No AI needed for metrics; AI may explain without causal claims                             | Owner isolation, consent, minimum aggregation, no causation and accuracy tests                                         |
| Administration                  | Existing `AdminModule` plus domain admin services                                                                                                                                    | Granular provider, data, flags, prompt, consent and source operations                       | All provider metadata, never raw secrets                                                   | Permission matrix, audit, dual control where needed, import and redaction tests                                        |
| Free platform partnerships      | `PartnershipsModule` only when approved; `Partner`, `SponsoredContent`, `AffiliateDisclosure`                                                                                        | Disclosed resource links and revocation                                                     | Partner feeds                                                                              | Explicit labels, no organic ranking influence, opt in recruiter visibility and audit tests                             |

## Database plan

Migrations are incremental and grouped by phase. Phase 0 adds only cross cutting tables
needed by more than one later domain:

1. `feature_flags` and scoped overrides.
2. `consent_versions` and append only `consent_records`.
3. `provider_configurations`, `provider_health`, and `provider_usage_events`, without secrets.
4. `data_sources` with authority, license, geography, effective period and freshness.
5. `documents`, `document_versions`, `document_processing_jobs`, and access logs.
6. `ai_prompt_versions`, `ai_requests`, and evaluation metadata with minimized payload hashes,
   not full private prompts or documents.
7. `data_subject_requests` for export, correction, and deletion workflows.

Each row uses UUIDs and explicit created and updated timestamps. User data has a user foreign
key and indexes beginning with that key. Private child data generally cascades on hard user
deletion. Audit and legal retention exceptions must have a documented lawful purpose and
expiry. Flexible provider payloads may use JSON only behind validated adapters.

Product entity migrations follow in their owning phase. Existing tables and `0001_initial`
remain unchanged.

## Feature flags

Environment defaults are the fail safe source. Administrator overrides are optional and
audited. A disabled feature returns `FEATURE_DISABLED` with the public feature name and no
provider call.

Phase 0 defines all major flags with `false` defaults:

`employerVerificationEnabled`, `jobSafetyEnabled`, `wageComplianceEnabled`,
`costOfLivingEnabled`, `relocationEnabled`, `careerProfileEnabled`,
`applicationTrackerEnabled`, `atsAnalysisEnabled`, `aiWritingEnabled`,
`careerRecommendationsEnabled`, `jobRecommendationsEnabled`, `mockInterviewsEnabled`,
`contractAnalysisEnabled`, `payslipAnalysisEnabled`, and `careerAssistantEnabled`.

Existing calculation, comparison, authentication, saved work, sharing, export,
administration and operational endpoints are not placed behind new flags.

## AI provider strategy

OpenAI is the production language and multimodal provider, accessed only from server side
adapters. The official SDK and Responses API are used with strict Structured Outputs.
Model identifiers remain configuration, never hard coded product promises. Current model
capabilities must be rechecked against the official [OpenAI model catalogue](https://developers.openai.com/api/docs/models)
before staging promotion.

`auto` is the default production explanation mode. It calls OpenAI only when the feature is
enabled, the user has current purpose specific consent, configuration is complete, the
request is inside content and cost limits, and policy permits the data. Frontend and backend
callers use `auto` or `ai_assisted` for the assisted experience. `deterministic_only` is for
privacy choice, tests, troubleshooting and outages.

Responses API text generation and Structured Outputs serve grounded explanation and
writing. Strict function calling is reserved for the conversational assistant so the model
can request validated platform operations but never fabricate their results. File and
vision inputs are used only through the approved document pipeline. File search is limited
to approved user owned or curated knowledge bases. Embeddings support semantic matching but
never form the sole authoritative score. Speech to text supports recorded practice.
Realtime voice is limited to explicit live practice and never interview assistance.

Web search is allowed only for current public research and must return citations. It is
labelled public research and cannot determine registration, tax, wage, currency, legal or
financial facts when an official provider exists. Background processing and webhooks are
used only for work that exceeds safe synchronous request time. Moderation is evaluated for
public or abusive user content, not used as a substitute for domain validation.

Every AI request records purpose, consent record, tool, prompt version, configured model,
safe provider request identifier, latency, token usage, estimated internal cost, outcome,
and deletion linkage. It does not log full CVs, contracts, payslips, recordings, prompts,
responses, keys or provider exceptions.

AI failures never remove deterministic results. Authentication, timeout, rate limit,
schema, grounding, safety and injection failures return a safe status. At most one controlled
repair is allowed. CI uses fake adapters and synthetic content. Live and staging checks need
separately approved credentials.

## External providers and blockers

| Dependency                                        | Current status                                       | Release condition                                                            |
| ------------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- |
| Original TDD, UI and UX brief, feature source     | Missing from repository                              | Product owner supplies authoritative versions and conflicts are resolved     |
| Official company registries                       | No provider credentials or country coverage approved | Adapter, access terms, country mapping, rate limits and sandbox test pass    |
| Wage rules                                        | No approved jurisdiction datasets                    | Official source, effective versions, legal review and import validation pass |
| Cost of living                                    | No licensed city dataset                             | License, geography, freshness and attribution are approved                   |
| Salary benchmarks and job listings                | No licensed providers                                | Terms permit storage, ranking and display; adapter contract passes           |
| Skills and occupation taxonomies                  | Provider not selected                                | License and version policy for O*NET, ESCO or alternative is approved        |
| Malware scanning                                  | No scanner endpoint or credentials                   | Adapter, quarantine flow and malicious fixture tests pass                    |
| OpenAI                                            | No backend key or approved model configuration       | Secret manager, consent, data agreement, model and live synthetic smoke pass |
| Speech to text and Realtime                       | No approved credentials                              | Audio consent, retention, region and sandbox smoke pass                      |
| Production S3 and email                           | Existing adapters, local configuration only          | Production secrets and staging delivery and lifecycle tests pass             |
| Browser stores                                    | No package or approval                               | Extension security review and store approval pass                            |
| Affiliate, institution and recruiter integrations | No agreements                                        | Disclosure, privacy, revocation and audit controls are approved              |

Missing credentials never trigger fabricated data. Features depending on these providers
remain disabled by default even when their internal adapters are complete.

## Security model

The first threat model covers malicious files, spoofed content types, archive bombs, prompt
injection, SSRF through job or provider URLs, cross user access, unsafe share links, queue
poisoning, replay, excessive AI use, provider response injection, browser token theft,
admin imports and sensitive logging.

Controls include strict DTOs, request and file size limits, MIME plus magic byte checks,
sanitized names, signed short lived URLs, malware quarantine, provider and URL allowlists,
timeouts, bounded retries, idempotency keys, ownership predicates, purpose specific consent,
least privilege, encryption, Pino redaction, output schemas, grounding validation, tool
allowlists, prompt separation, audit logs and deletion evidence.

New controllers must prove ownership before returning whether a record exists. Queue jobs
carry record identifiers, not private document contents. Provider responses are untrusted
and validated before persistence. Generated HTML is encoded. No secret is stored in a
database provider row or sent to a browser.

## Privacy plan

User data is private by default. Consent is separate for CV, documents, AI, audio,
recommendations, analytics, email, recruiter visibility, research and affiliate purposes.
Withdrawal prevents future processing and schedules deletion where requested. It does not
silently erase audit evidence that must be retained, but the retention reason and expiry
must be explicit.

AI receives the minimum evidence needed for one task. Profile corrections and extracted
facts remain suggestions until the user accepts them. Recruiter visibility is optional,
revocable and never required for free tools. Private data is never used to train an external
model without explicit informed consent and an approved provider agreement.

## Testing plan

Every phase must pass the existing quality command and retain at least the current global
coverage thresholds. New tests include domain units, controllers, repositories, PostgreSQL
integration, worker behavior, provider contracts, authorization, ownership, consent,
migration, OpenAPI, security, idempotency, failure recovery and deterministic live smoke.

Financial tests cover zero, upper limits, decimal precision, effective dates, overrides,
rule overlaps, scenario ranges, multi offer ordering, equity vesting and contractor break
even. AI tests cover schemas, consent, isolation, unsupported claims, prompt injection,
tool selection, validated function arguments, cost limits, one repair and fallback. CI
never depends on paid APIs.

At each phase boundary run:

1. `npm run format:check`
2. `npm run lint`
3. `npm run typecheck`
4. `npm run prisma:validate`
5. migration deploy and status on an empty PostgreSQL database
6. migration deploy from the previous release schema
7. unit, integration, end to end and coverage tests
8. `npm run openapi:generate` and `npm run openapi:check`
9. full and production dependency audits
10. production Docker build
11. API and worker health, readiness, queue and graceful shutdown checks
12. deterministic live smoke tests

The smoke script must be made idempotent or use a unique fixture jurisdiction before it is
used as a repeated phase gate. Its current fixed `QV` fixture conflicts on a second run.

## Migration strategy

Each phase has one or more forward only Prisma migrations. Migrations add nullable columns
or new tables before code depends on them. Destructive changes use expand, backfill, switch,
and contract across releases. Backfills are resumable and measured. Production seeds never
contain invented rules.

Verification uses two databases: one empty database and one restored from the prior release.
Both run `prisma migrate deploy`, schema invariants, indexes, foreign keys and smoke tests.
Large table changes require lock and duration measurement before promotion.

## Rollback strategy

Feature flags are the first rollback mechanism. API and worker code can roll back while new
tables remain unused. Migrations must remain backward compatible for at least one release.
Provider incidents disable only the affected flag and expose degraded health.

Before every production migration, take and verify a PostgreSQL snapshot. A migration that
cannot be safely reversed requires an explicit restore plan and maintenance decision. Redis
queue data is drainable or replayable through idempotent jobs. Document objects use versioned
keys and lifecycle rules so database rollback cannot expose deleted or replaced content.

## Delivery phases

### Phase 0: foundation

Deliver the audited plan, feature flags, consent and governance, provider management,
document infrastructure, AI orchestration contracts, source metadata, migrations, threat
model, OpenAPI contracts, tests and operations documentation. Provider dependent features
remain disabled.

### Phase 1: trust and financial decisions

Deliver employer verification, job safety, wage compliance, cost of living, disposable
income, relocation, total rewards, equity, multi offer, negotiation, contractor and work
arrangement comparisons. Release only jurisdictions and sources that pass provider and data
approval.

### Phase 2: profile and application flow

Deliver career profiles, CV parsing and versions, application tracking, ATS analysis, CV
building, application writing, career journal, contract extraction and payslip analysis.

### Phase 3: connected discovery

Deliver skills inventory and gaps, learning plans, career and job recommendations, the job
clipper and controlled autofill. Licensing and browser approval remain explicit gates.

### Phase 4: interview and long term management

Deliver interview workspaces, private voice mock interviews, career planning, performance
reviews, earnings projections, analytics and notifications.

### Phase 5: connected assistant and ecosystem

Deliver the consent aware conversational router, strict tool calls, cross tool explanations,
institution foundations, optional recruiter introductions, privacy preserving aggregate
analytics and operational dashboards.

## Documentation plan

Phase 0 creates or updates architecture, feature matrix, traceability, data sources, AI
strategy, privacy and consent, security, provider adapters, deployment, staging, operations,
browser extension and implementation status documents. Each later phase updates those files
with evidence and never marks an empty scaffold complete.

## Definition of ready for a feature

A feature may enter implementation only when its module boundary, owner, authoritative data,
consent purpose, feature flag, provider contract, public DTO, migration, threat model and test
evidence are defined. Provider dependent work also needs approved terms or an explicit
disabled mock only status.

## Definition of complete for a phase

A phase is complete only when migrations pass from empty and previous schemas, all protected
tests still pass, new ownership and consent tests pass, OpenAPI is current, Docker API and
worker are healthy, live smoke passes, audits pass, documentation is honest, the phase is
committed separately, and the worktree is clean.
