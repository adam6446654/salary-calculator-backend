import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

import { PrismaClient } from '@prisma/client';
import { Queue } from 'bullmq';

process.env.DATABASE_URL ??= 'postgresql://salary:salary@localhost:5432/salary_calculator';

const baseUrl = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';
const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
const adminEmail = process.env.DEV_ADMIN_EMAIL ?? 'admin@salary-calculator.example.com';
const adminPassword = process.env.DEV_ADMIN_PASSWORD ?? 'AdminPassword1';
const prisma = new PrismaClient();
const maintenance = new Queue('maintenance', { connection: { url: redisUrl } });
const evidence: string[] = [];

interface ApiOptions {
  method?: string;
  token?: string;
  cookie?: string;
  body?: unknown;
  form?: FormData;
  expected?: number | number[];
  binary?: boolean;
}

interface ApiResult<T = Record<string, unknown>> {
  status: number;
  data: T;
  cookie?: string;
  contentType: string;
  bytes?: Uint8Array;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function record(message: string): void {
  evidence.push(message);
  process.stdout.write(`PASS ${message}\n`);
}

async function api<T = Record<string, unknown>>(
  path: string,
  options: ApiOptions = {},
): Promise<ApiResult<T>> {
  const headers = new Headers({ 'x-correlation-id': `smoke-${randomUUID()}` });
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);
  if (options.cookie) headers.set('cookie', options.cookie);
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });
  const expected = Array.isArray(options.expected) ? options.expected : [options.expected ?? 200];
  const contentType = response.headers.get('content-type') ?? '';
  let data = {} as T;
  let bytes: Uint8Array | undefined;
  if (options.binary) {
    bytes = new Uint8Array(await response.arrayBuffer());
  } else if (response.status !== 204) {
    const text = await response.text();
    data = (text && contentType.includes('json') ? JSON.parse(text) : { text }) as T;
  }
  if (!expected.includes(response.status)) {
    throw new Error(
      `${options.method ?? 'GET'} ${path}: expected ${expected.join('/')}, received ${response.status}: ${JSON.stringify(data)}`,
    );
  }
  const setCookie = response.headers.get('set-cookie');
  return {
    status: response.status,
    data,
    cookie: setCookie?.split(';', 1)[0],
    contentType,
    bytes,
  };
}

async function waitFor<T>(
  description: string,
  load: () => Promise<T | undefined> | T | undefined,
): Promise<T> {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const value = await load();
    if (value !== undefined) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timed out waiting for ${description}`);
}

function dockerExecutable(): string {
  return process.platform === 'win32'
    ? 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe'
    : 'docker';
}

async function previewEmail(email: string, subject: string): Promise<{ text: string }> {
  return waitFor(`email preview ${subject}`, () => {
    const code = [
      "const fs=require('fs')",
      "const root='/app/email-previews'",
      'if(!fs.existsSync(root))process.exit(2)',
      "const messages=fs.readdirSync(root).filter(f=>f.endsWith('.json')).map(f=>JSON.parse(fs.readFileSync(root+'/'+f,'utf8')))",
      'const found=messages.find(m=>m.to===process.argv[1]&&m.subject===process.argv[2])',
      'if(!found)process.exit(3)',
      'process.stdout.write(JSON.stringify(found))',
    ].join(';');
    try {
      const output = execFileSync(
        dockerExecutable(),
        ['compose', 'exec', '-T', 'worker', 'node', '-e', code, email, subject],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      );
      return JSON.parse(output) as { text: string };
    } catch {
      return undefined;
    }
  });
}

function tokenFromEmail(message: { text: string }): string {
  const match = message.text.match(/https?:\/\/\S+/);
  assert(match, 'email preview did not contain a URL');
  const url = new URL(match[0].replace(/[.,]$/, ''));
  const token = url.searchParams.get('token');
  assert(token, 'email preview URL did not contain a token');
  return token;
}

async function runMaintenance(name: string): Promise<void> {
  const job = await maintenance.add(
    name,
    {},
    {
      jobId: `smoke-${name}-${randomUUID()}`,
      attempts: 1,
      removeOnComplete: false,
      removeOnFail: false,
    },
  );
  await waitFor(`${name} job`, async () => {
    const state = await job.getState();
    if (state === 'failed') throw new Error(`${name} job failed: ${job.failedReason}`);
    return state === 'completed' ? true : undefined;
  });
  record(`${name} background job completed`);
}

function offer(
  taxYearId: string,
  countryCode = 'XT',
  currency = 'XTS',
  salary = '80000',
): Record<string, string> {
  return {
    salary,
    salaryFrequency: 'annual',
    countryCode,
    taxYearId,
    currency,
    weeklyHours: '40',
    workingDaysPerWeek: '5',
    workingWeeksPerYear: '52',
    expectedOvertimeHoursPerYear: '20',
    paidLeaveDays: '20',
    commuteDaysPerWeek: '3',
    dailyRoundTripCommuteMinutes: '60',
    commuteCostPerDay: '12',
    bonusAnnual: '5000',
    commissionAnnual: '2500',
    employerContributionPercent: '5',
    otherBenefitsAnnualValue: '3000',
    usableBenefitPercent: '75',
    workRelatedExpensesAnnual: '1200',
  };
}

async function main(): Promise<void> {
  const health = await api<{ status: string }>('/health');
  assert(health.data.status === 'ok', 'health response was not ok');
  record('live /health returned ok');
  const ready = await api<{ status: string; dependencies: Record<string, string> }>('/ready');
  assert(ready.data.status === 'ready', 'readiness response was not ready');
  assert(
    ready.data.dependencies.database === 'up' && ready.data.dependencies.redis === 'up',
    'readiness dependencies were not up',
  );
  record('live /ready confirmed PostgreSQL and Redis');
  const openapi = await api<Record<string, unknown>>('/api/docs-json');
  assert(openapi.data.openapi === '3.0.0', 'runtime OpenAPI document was unavailable');
  record('runtime OpenAPI document loaded');

  const countries = await api<Array<{ code: string }>>('/v1/tax-reference/countries');
  assert(
    countries.data.some((country) => country.code === 'XT'),
    'synthetic seed country missing',
  );
  const years = await api<Array<{ id: string; year: number }>>(
    '/v1/tax-reference/countries/XT/tax-years',
  );
  const seededYear = years.data.find((year) => year.year === 2099);
  assert(seededYear, 'synthetic seed tax year missing');

  const calculationInput = offer(seededYear.id);
  const calculation = await api<{ adjustedAnnualValue: string }>('/v1/calculations', {
    method: 'POST',
    body: calculationInput,
    expected: 200,
  });
  assert(
    Number(calculation.data.adjustedAnnualValue) > 0,
    'guest calculation produced no adjusted value',
  );
  record('guest single-offer calculation completed');
  const comparisonInput = {
    offerA: calculationInput,
    offerB: { ...calculationInput, salary: '85000', paidLeaveDays: '25' },
    comparisonCurrency: 'XTS',
  };
  const comparison = await api<{ reasons: unknown[] }>('/v1/comparisons', {
    method: 'POST',
    body: comparisonInput,
    expected: 200,
  });
  assert(comparison.data.reasons.length > 0, 'comparison returned no reason codes');
  record('guest two-offer comparison completed');

  await runMaintenance('refresh-currency');
  const rate = await api<{ rate: string }>('/v1/currency/rates/XTS/USD');
  assert(Number(rate.data.rate) > 0, 'refreshed currency rate was unavailable');
  record('currency refresh persisted a usable cross-currency rate');

  const runId = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const userEmail = `smoke-${runId}@example.test`;
  const originalPassword = 'SmokePassword1';
  const changedPassword = 'ChangedPassword2';
  const registration = await api<{ id: string }>('/v1/auth/register', {
    method: 'POST',
    body: { email: userEmail, password: originalPassword, termsAccepted: true },
    expected: 201,
  });
  assert(registration.data.id, 'registration did not return a user id');
  const verificationEmail = await previewEmail(userEmail, 'Verify your Salary Calculator account');
  await api('/v1/auth/verify-email', {
    method: 'POST',
    body: { token: tokenFromEmail(verificationEmail) },
    expected: 204,
  });
  record('registration, email job, and email verification completed');

  const login = await api<{ accessToken: string }>('/v1/auth/login', {
    method: 'POST',
    body: { email: userEmail, password: originalPassword },
  });
  assert(login.data.accessToken && login.cookie, 'login did not return both token types');
  const firstCookie = login.cookie;
  const refresh = await api<{ accessToken: string }>('/v1/auth/refresh', {
    method: 'POST',
    cookie: firstCookie,
  });
  assert(
    refresh.data.accessToken && refresh.cookie && refresh.cookie !== firstCookie,
    'refresh token did not rotate',
  );
  const replay = await api<{ code: string }>('/v1/auth/refresh', {
    method: 'POST',
    cookie: firstCookie,
    expected: 401,
  });
  assert(replay.data.code === 'REFRESH_TOKEN_REUSED', 'refresh replay was not detected');
  record('login, refresh rotation, and replay-family revocation completed');
  let accessToken = refresh.data.accessToken;

  const savedCalculation = await api<{ id: string }>('/v1/saved-calculations', {
    method: 'POST',
    token: accessToken,
    body: { label: 'Smoke calculation', input: calculationInput },
    expected: 201,
  });
  assert(savedCalculation.data.id, 'saved calculation did not return an id');
  await api(`/v1/saved-calculations/${savedCalculation.data.id}`, { token: accessToken });
  await api(`/v1/saved-calculations/${savedCalculation.data.id}`, {
    method: 'PATCH',
    token: accessToken,
    body: { label: 'Renamed calculation' },
  });
  const savedList = await api<{ items: Array<{ id: string }> }>(
    '/v1/saved-calculations?page=1&pageSize=10&sortBy=label&sortOrder=asc',
    { token: accessToken },
  );
  assert(
    savedList.data.items.some((item) => item.id === savedCalculation.data.id),
    'saved calculation list omitted created record',
  );
  record('save, reopen, list, and rename calculation flow completed');

  const savedComparison = await api<{ id: string }>('/v1/saved-comparisons', {
    method: 'POST',
    token: accessToken,
    body: { label: 'Smoke comparison', input: comparisonInput },
    expected: 201,
  });
  await api(`/v1/saved-comparisons/${savedComparison.data.id}`, { token: accessToken });
  record('save and reopen comparison flow completed');

  const share = await api<{ id: string; slug: string }>('/v1/share-links', {
    method: 'POST',
    token: accessToken,
    body: { resourceType: 'CALCULATION', resourceId: savedCalculation.data.id },
    expected: 201,
  });
  await api(`/v1/shared/${share.data.slug}`);
  await api(`/v1/share-links/${share.data.id}`, {
    method: 'DELETE',
    token: accessToken,
    expected: 204,
  });
  const revoked = await api<{ code: string }>(`/v1/shared/${share.data.slug}`, { expected: 410 });
  assert(revoked.data.code === 'SHARE_REVOKED', 'revoked share remained accessible');
  const expiringShare = await api<{ id: string; slug: string }>('/v1/share-links', {
    method: 'POST',
    token: accessToken,
    body: {
      resourceType: 'CALCULATION',
      resourceId: savedCalculation.data.id,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
    expected: 201,
  });
  await prisma.shareLink.update({
    where: { id: expiringShare.data.id },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  const expired = await api<{ code: string }>(`/v1/shared/${expiringShare.data.slug}`, {
    expected: 410,
  });
  assert(expired.data.code === 'SHARE_EXPIRED', 'expired share did not return gone');
  const regeneratedSource = await api<{ id: string }>('/v1/share-links', {
    method: 'POST',
    token: accessToken,
    body: { resourceType: 'COMPARISON', resourceId: savedComparison.data.id },
    expected: 201,
  });
  const regenerated = await api<{ id: string; slug: string }>(
    `/v1/share-links/${regeneratedSource.data.id}/regenerate`,
    {
      method: 'POST',
      token: accessToken,
      expected: 201,
    },
  );
  await api(`/v1/shared/${regenerated.data.slug}`);
  record('share creation, access, revocation, expiry, and regeneration completed');

  const exportIds: string[] = [];
  for (const format of ['PDF', 'CSV']) {
    const created = await api<{ id: string }>('/v1/exports', {
      method: 'POST',
      token: accessToken,
      body: {
        resourceType: format === 'PDF' ? 'CALCULATION' : 'COMPARISON',
        resourceId: format === 'PDF' ? savedCalculation.data.id : savedComparison.data.id,
        format,
        filename: `smoke-${format.toLowerCase()}`,
      },
      expected: 201,
    });
    exportIds.push(created.data.id);
    await waitFor(`${format} export`, async () => {
      const detail = await api<{ status: string; errorCode?: string }>(
        `/v1/exports/${created.data.id}`,
        { token: accessToken },
      );
      if (detail.data.status === 'FAILED')
        throw new Error(`${format} export failed: ${detail.data.errorCode}`);
      return detail.data.status === 'COMPLETE' ? true : undefined;
    });
    const download = await api(`/v1/exports/${created.data.id}/download`, {
      token: accessToken,
      binary: true,
    });
    assert(download.bytes && download.bytes.length > 20, `${format} export download was empty`);
    assert(
      download.contentType.includes(format === 'PDF' ? 'pdf' : 'csv'),
      `${format} export content type was incorrect`,
    );
  }
  record('queued PDF and CSV export jobs generated authorized downloads');

  const adminLogin = await api<{ accessToken: string }>('/v1/auth/login', {
    method: 'POST',
    body: { email: adminEmail, password: adminPassword },
  });
  const adminToken = adminLogin.data.accessToken;
  assert(adminToken, 'development admin login failed');
  await api('/v1/admin/platform/feature-flags/aiWritingEnabled', {
    method: 'PATCH',
    token: accessToken,
    body: { enabled: true },
    expected: 403,
  });
  await api('/v1/admin/platform/feature-flags/aiWritingEnabled', {
    method: 'PATCH',
    token: adminToken,
    body: { enabled: false },
  });
  await api('/v1/admin/platform/feature-flags/aiWritingEnabled/overrides', {
    method: 'PUT',
    token: adminToken,
    body: { scope: 'USER', scopeKey: registration.data.id, enabled: true },
  });
  const enabledFeatures = await api<{
    items: Array<{ key: string; enabled: boolean; source: string }>;
  }>('/v1/features', { token: accessToken });
  const writingFeature = enabledFeatures.data.items.find(
    (feature) => feature.key === 'aiWritingEnabled',
  );
  assert(
    enabledFeatures.data.items.length === 15 &&
      writingFeature?.enabled === true &&
      writingFeature.source === 'user_override',
    'user feature override did not resolve correctly',
  );
  await api(
    `/v1/admin/platform/feature-flags/aiWritingEnabled/overrides/USER/${registration.data.id}`,
    { method: 'DELETE', token: adminToken, expected: 204 },
  );
  const disabledFeatures = await api<{
    items: Array<{ key: string; enabled: boolean }>;
  }>('/v1/features', { token: accessToken });
  assert(
    disabledFeatures.data.items.find((feature) => feature.key === 'aiWritingEnabled')?.enabled ===
      false,
    'feature did not return to its safe default after removing the override',
  );
  record('feature catalogue, admin permission, and user override controls completed');
  const providerBody = {
    kind: 'OPENAI',
    displayName: 'OpenAI',
    enabled: false,
    capabilities: ['structured_text'],
    timeoutMs: 20_000,
    dailyRequestLimit: 20,
    publicMetadata: { region: 'global' },
  };
  await api('/v1/admin/platform/providers/openai', {
    method: 'PUT',
    token: accessToken,
    body: providerBody,
    expected: 403,
  });
  await api('/v1/admin/platform/providers/openai', {
    method: 'PUT',
    token: adminToken,
    body: { ...providerBody, publicMetadata: { nested: { apiKey: 'must-not-persist' } } },
    expected: 400,
  });
  await api('/v1/admin/platform/providers/openai', {
    method: 'PUT',
    token: adminToken,
    body: providerBody,
  });
  const providers = await api<{
    items: Array<{ key: string; enabled: boolean; publicMetadata?: Record<string, unknown> }>;
  }>('/v1/admin/platform/providers', { token: adminToken });
  const openAiProvider = providers.data.items.find((provider) => provider.key === 'openai');
  assert(
    openAiProvider?.enabled === false && openAiProvider.publicMetadata?.region === 'global',
    'provider configuration was not returned safely',
  );
  const providerUsage = await api<{ requestCount: number; outcomes: Record<string, number> }>(
    '/v1/admin/platform/providers/openai/usage?days=7',
    { token: adminToken },
  );
  assert(
    providerUsage.data.requestCount >= 0 && providerUsage.data.outcomes !== undefined,
    'provider usage summary was not available',
  );
  record('provider configuration, secret rejection, permission, and usage controls completed');
  const sourceBody = {
    name: 'Smoke public research source',
    kind: 'PUBLIC_RESEARCH',
    authority: 'Smoke research publisher',
    sourceUrl: 'https://example.com/research',
    licenseName: 'Smoke test terms',
    licenseUrl: 'https://example.com/terms',
    geographies: ['gb', 'US', 'gb'],
    effectiveFrom: '2026-01-01',
    refreshCadence: 'monthly',
    active: true,
    metadata: { internalReviewNote: 'smoke only' },
  };
  await api('/v1/admin/platform/data-sources/smoke_public_research', {
    method: 'PUT',
    token: accessToken,
    body: sourceBody,
    expected: 403,
  });
  await api('/v1/admin/platform/data-sources/smoke_public_research', {
    method: 'PUT',
    token: adminToken,
    body: { ...sourceBody, metadata: { nested: { accessToken: 'must-not-persist' } } },
    expected: 400,
  });
  await api('/v1/admin/platform/data-sources/smoke_public_research', {
    method: 'PUT',
    token: adminToken,
    body: sourceBody,
  });
  await api('/v1/admin/platform/data-sources/smoke_public_research/checked', {
    method: 'POST',
    token: adminToken,
  });
  const publicSources = await api<{
    items: Array<{
      key: string;
      kind: string;
      geographies: string[];
      lastCheckedAt: string | null;
      metadata?: unknown;
    }>;
  }>('/v1/data-sources');
  const publicResearch = publicSources.data.items.find(
    (source) => source.key === 'smoke_public_research',
  );
  assert(
    publicResearch?.kind === 'PUBLIC_RESEARCH' &&
      publicResearch.geographies.join(',') === 'GB,US' &&
      Boolean(publicResearch.lastCheckedAt) &&
      publicResearch.metadata === undefined,
    'public source provenance was incomplete or exposed internal metadata',
  );
  record('source provenance, public research label, freshness, and admin controls completed');
  const consentVersion = await api<{ id: string }>('/v1/admin/platform/consent-versions', {
    method: 'POST',
    token: adminToken,
    body: {
      purpose: 'AI_ASSISTANCE',
      version: `smoke-${runId}`,
      notice: 'Allow approved AI assistance for this smoke test request only.',
      effectiveAt: new Date(Date.now() - 1000).toISOString(),
    },
    expected: 201,
  });
  await api(`/v1/admin/platform/consent-versions/${consentVersion.data.id}/activate`, {
    method: 'POST',
    token: adminToken,
  });
  await api('/v1/admin/platform/consent-versions', {
    method: 'POST',
    token: accessToken,
    body: {
      purpose: 'AI_ASSISTANCE',
      version: `forbidden-${runId}`,
      notice: 'A normal user must not be allowed to publish this notice.',
      effectiveAt: new Date(Date.now() - 1000).toISOString(),
    },
    expected: 403,
  });
  const noticesBefore = await api<{
    items: Array<{ purpose: string; version: string; granted: boolean }>;
  }>('/v1/consent/notices', { token: accessToken });
  const currentNotice = noticesBefore.data.items.find(
    (notice) => notice.purpose === 'AI_ASSISTANCE',
  );
  assert(
    currentNotice?.version === `smoke-${runId}` && currentNotice.granted === false,
    'current consent notice was not available before grant',
  );
  await api('/v1/consent', {
    method: 'POST',
    token: accessToken,
    body: {
      purpose: 'AI_ASSISTANCE',
      version: `smoke-${runId}`,
      accepted: true,
      source: 'web',
    },
    expected: 201,
  });
  await api('/v1/consent/AI_ASSISTANCE', {
    method: 'DELETE',
    token: accessToken,
    expected: 204,
  });
  const consentHistory = await api<{
    items: Array<{ action: string; purpose: string }>;
  }>('/v1/consent/history', { token: accessToken });
  assert(
    consentHistory.data.items[0]?.action === 'WITHDRAWN' &&
      consentHistory.data.items[1]?.action === 'GRANTED' &&
      consentHistory.data.items.every((event) => event.purpose === 'AI_ASSISTANCE'),
    'consent grant and withdrawal were not preserved as append only events',
  );
  record('versioned consent notice, grant, withdrawal, history, and admin permission completed');
  const countryCode = 'QV';
  await api('/v1/admin/countries', {
    method: 'POST',
    token: adminToken,
    body: { code: countryCode, name: 'Verification Jurisdiction', defaultCurrency: 'USD' },
    expected: 201,
  });
  const taxYear = await api<{ id: string }>('/v1/admin/tax-years', {
    method: 'POST',
    token: adminToken,
    body: {
      countryCode,
      year: 2098,
      effectiveFrom: '2098-01-01',
      effectiveTo: '2098-12-31',
      currency: 'USD',
      officialSourceName: 'Deterministic smoke fixture',
      officialSourceUrl: 'https://example.invalid/smoke-fixture',
      lastReviewedAt: '2026-07-15',
    },
    expected: 201,
  });
  await api(`/v1/admin/tax-years/${taxYear.data.id}/tax-brackets`, {
    method: 'POST',
    token: adminToken,
    body: { lowerBound: '0', upperBound: null, ratePercent: '15', sortOrder: 0 },
    expected: 201,
  });
  const overlap = await api<{ code: string }>(
    `/v1/admin/tax-years/${taxYear.data.id}/tax-brackets`,
    {
      method: 'POST',
      token: adminToken,
      body: { lowerBound: '1000', upperBound: null, ratePercent: '20', sortOrder: 1 },
      expected: 409,
    },
  );
  assert(overlap.data.code === 'TAX_BRACKETS_INVALID', 'overlapping brackets were accepted');
  await api(`/v1/admin/tax-years/${taxYear.data.id}/deduction-rules`, {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Synthetic social contribution',
      kind: 'PERCENTAGE',
      ratePercent: '2',
      capAmount: '3000',
      taxableBasis: 'GROSS_TAXABLE_INCOME',
      sortOrder: 0,
    },
    expected: 201,
  });
  const csv = 'lower_bound,upper_bound,rate_percent,sort_order\n0,50000,10,0\n50000,,20,1\n';
  const previewForm = new FormData();
  previewForm.set('file', new Blob([csv], { type: 'text/csv' }), 'brackets.csv');
  const preview = await api<{ valid: boolean }>('/v1/admin/tax-imports/preview', {
    method: 'POST',
    token: adminToken,
    form: previewForm,
    expected: 201,
  });
  assert(preview.data.valid, 'valid CSV preview was rejected');
  const importForm = new FormData();
  importForm.set('file', new Blob([csv], { type: 'text/csv' }), 'brackets.csv');
  await api(`/v1/admin/tax-imports/${taxYear.data.id}`, {
    method: 'POST',
    token: adminToken,
    form: importForm,
    expected: 201,
  });
  await api(`/v1/admin/tax-years/${taxYear.data.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'PUBLISHED' },
  });
  const audit = await api<{ total: number }>(
    '/v1/admin/audit-logs?page=1&pageSize=100&countryCode=QV',
    { token: adminToken },
  );
  assert(audit.data.total >= 4, 'administrative audit records were not created');
  record(
    'admin country, tax year, bracket validation, deduction, CSV import, publication, and audit flows completed',
  );

  const crossComparison = await api<{ exchangeRates: unknown[] }>('/v1/comparisons', {
    method: 'POST',
    expected: 200,
    body: {
      offerA: calculationInput,
      offerB: offer(taxYear.data.id, 'QV', 'USD', '60000'),
      comparisonCurrency: 'USD',
    },
  });
  assert(
    crossComparison.data.exchangeRates.length > 0,
    'cross-currency comparison omitted exchange metadata',
  );
  record('guest cross-currency comparison completed');

  const selfDisable = await api<{ code: string }>(
    `/v1/admin/users/${(await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })).id}`,
    {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'DISABLED' },
      expected: 403,
    },
  );
  assert(
    selfDisable.data.code === 'ADMIN_SELF_DISABLE_FORBIDDEN',
    'admin self-disable protection failed',
  );
  await api(`/v1/admin/users/${registration.data.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'DISABLED' },
  });
  await api('/v1/auth/login', {
    method: 'POST',
    body: { email: userEmail, password: originalPassword },
    expected: 401,
  });
  await api(`/v1/admin/users/${registration.data.id}`, {
    method: 'PATCH',
    token: adminToken,
    body: { status: 'ACTIVE' },
  });
  const relogin = await api<{ accessToken: string }>('/v1/auth/login', {
    method: 'POST',
    body: { email: userEmail, password: originalPassword },
  });
  accessToken = relogin.data.accessToken;
  record('user disable/enable and admin self-disable protections completed');

  const expiredTokenHash = createHash('sha256').update(randomUUID()).digest('hex');
  await prisma.emailVerificationToken.create({
    data: {
      userId: registration.data.id,
      tokenHash: expiredTokenHash,
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  await prisma.passwordResetToken.create({
    data: {
      userId: registration.data.id,
      tokenHash: createHash('sha256').update(randomUUID()).digest('hex'),
      expiresAt: new Date(Date.now() - 1000),
    },
  });
  await runMaintenance('cleanup-tokens');
  assert(
    (await prisma.emailVerificationToken.count({ where: { tokenHash: expiredTokenHash } })) === 0,
    'expired verification token was not cleaned',
  );
  await runMaintenance('cleanup-shares');
  assert(
    (await prisma.shareLink.count({ where: { id: expiringShare.data.id } })) === 0,
    'expired share was not cleaned',
  );
  await prisma.export.updateMany({
    where: { id: { in: exportIds } },
    data: { expiresAt: new Date(Date.now() - 1000) },
  });
  await runMaintenance('cleanup-exports');
  assert(
    (await prisma.export.count({
      where: { id: { in: exportIds }, status: 'EXPIRED', storageKey: null },
    })) === exportIds.length,
    'expired exports were not cleaned',
  );
  record('expired token, share-link, export, and storage cleanup verified');

  await api('/v1/auth/forgot-password', {
    method: 'POST',
    body: { email: userEmail },
    expected: 202,
  });
  const resetEmail = await previewEmail(userEmail, 'Reset your Salary Calculator password');
  await api('/v1/auth/reset-password', {
    method: 'POST',
    body: { token: tokenFromEmail(resetEmail), password: changedPassword },
    expected: 204,
  });
  await api('/v1/auth/login', {
    method: 'POST',
    body: { email: userEmail, password: originalPassword },
    expected: 401,
  });
  const changedLogin = await api<{ accessToken: string }>('/v1/auth/login', {
    method: 'POST',
    body: { email: userEmail, password: changedPassword },
  });
  accessToken = changedLogin.data.accessToken;
  assert(changedLogin.cookie, 'post-reset login had no refresh cookie');
  await api(`/v1/saved-comparisons/${savedComparison.data.id}`, {
    method: 'DELETE',
    token: accessToken,
    expected: 204,
  });
  await api(`/v1/saved-calculations/${savedCalculation.data.id}`, {
    method: 'DELETE',
    token: accessToken,
    expected: 204,
  });
  await api('/v1/auth/logout', {
    method: 'POST',
    token: accessToken,
    cookie: changedLogin.cookie,
    expected: 204,
  });
  await api('/v1/auth/refresh', { method: 'POST', cookie: changedLogin.cookie, expected: 401 });
  record('password reset, password invalidation, deletion, logout, and revoked refresh completed');

  process.stdout.write(`SMOKE COMPLETE (${evidence.length} evidence groups)\n`);
}

main()
  .catch((error: unknown) => {
    process.stderr.write(`SMOKE FAILED: ${error instanceof Error ? error.stack : String(error)}\n`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await maintenance.close();
    await prisma.$disconnect();
  });
