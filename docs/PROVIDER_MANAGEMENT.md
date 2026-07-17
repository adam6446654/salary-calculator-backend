# Provider management

Provider management keeps operational controls separate from credentials. Administrators
can register a provider's public name, kind, capabilities, enabled state, timeout, daily
request allowance, and harmless public metadata. API keys and other credentials remain in
the deployment secret store and are never accepted by this API or returned to a browser.

Metadata is rejected when any nested field looks like a token, password, secret,
authorization value, credential, or API key. Administrative changes use the existing role
guard and audit log. A normal user cannot read or change provider settings.

Adapters append health observations with a safe error code and optional latency. They also
append usage events containing units, internal cost estimates, outcomes, and provider request
identifiers. The administrator usage endpoint returns totals and outcome counts for a bounded
period; it does not expose individual user events.

The OpenAI orchestrator respects a managed provider's enabled state and daily allowance. If
there is no provider row, environment configuration remains authoritative so a newly
configured deployment can start normally. Once an administrator creates the row, disabling
it forces automatic mode to use the deterministic fallback. Successful and failed managed
calls are added to the usage ledger.

This feature does not call OpenAI or any other external service by itself. Health checks are
recorded by approved adapters rather than allowing an administrator or browser to submit an
arbitrary URL, which avoids turning the management API into a server side request tool.
