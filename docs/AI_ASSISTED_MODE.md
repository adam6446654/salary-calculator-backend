# AI assisted mode

This layer gives Career OS features one consistent way to use OpenAI without handing exact
financial or compliance decisions to a language model. A feature supplies its instructions,
the user input, a strict Zod output schema, and a deterministic fallback. The shared
orchestrator applies the platform checks and records the outcome.

## OpenAI capability choice

The selected capabilities are the Responses API and Structured Outputs. Responses produces
the explanation or guidance requested by a feature. Structured Outputs validates the answer
against the feature's schema before the application can use it. The request is sent with
storage disabled and a one way safety identifier instead of the user's account identifier.

Function calling will be added by the individual features that need verified calculations or
official lookups. Web search, file input, file search, embeddings, speech, realtime voice,
vision, moderation, background processing, and webhooks are not part of this shared text
execution layer. Those capabilities belong in separate features where their data, consent,
latency, and reliability needs can be assessed properly.

## Runtime rules

`AUTO` is the default for every caller. It uses OpenAI when the product feature is enabled,
the user has current purpose specific consent, OpenAI is configured, the input is within the
size limit, and the user's daily allowance remains available. `AI_ASSISTED` follows the same
safety gates when a caller explicitly requests AI. `DETERMINISTIC_ONLY` is available for
users or internal flows that must avoid a provider call, but it is not the production default.

Only the feature's instructions and bounded input are sent to OpenAI. Raw input and output
are never written to the AI request ledger. The ledger stores hashes, the prompt version,
model, provider request identifier, token counts, latency, safe error codes, and whether a
fallback was used. The feature remains responsible for choosing authoritative backend data
before it calls the model.

When a feature uses current public research, it must pass approved source catalogue entries
alongside the relevant facts and return their citations. Public research stays labelled as
supporting research and cannot become official verification through model wording.

Current consent for the feature's declared purpose is required before any provider call. If
configuration, limits, output validation, rate limits, or provider availability prevent a
safe call, `AUTO` returns the feature's deterministic fallback. Missing consent and disabled
features are blocked rather than bypassed.

The default timeout is 20 seconds, output is capped at 1,200 tokens, and each user is limited
to 20 provider attempts in a rolling day. Actual latency and cost depend on the configured
model and the feature's input, so token and timing data are retained for later operational
reporting. Unit tests cover automatic provider use, deterministic mode, consent enforcement,
unconfigured providers, safe failure recording, and fallback behavior. Each consuming
feature must add its own output quality evaluations before release.
