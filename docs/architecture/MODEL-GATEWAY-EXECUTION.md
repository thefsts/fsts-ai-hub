# FSTS AI Hub — Model Gateway Execution Path

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2, Chat 2 (provider-neutral execution path + first provider adapter)

## 1. Purpose

This document describes the provider-neutral execution path added to the Model
Gateway in Phase 2, Chat 2. It builds on the existing routing foundation
(`decideModelRoute`, `detectModelGatewayBypass`, `normalizeProviderError`) and
the cost-optimization priority order, and adds:

- a provider-neutral request/response contract,
- a validated, deny-by-default model/provider registry,
- explicit allowlisted fallback handling,
- provider timeouts, cancellation, and bounded safe retries,
- provider error classification and redaction,
- token usage normalization (estimated and provider-reported),
- one concrete provider adapter (OpenAI-compatible Chat Completions).

The gateway remains the mandatory choke point for all model calls (see ADR
0004). Nothing in this change introduces a second path to a provider.

## 2. Module Map

All code lives under `services/model-gateway/src/`:

| File                 | Responsibility                                                                                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contracts.ts`       | Provider-neutral request/response contracts and the `ProviderAdapter` interface.                                                                 |
| `registry.ts`        | Zod-validated provider, model, and fallback-policy registry. Deny-by-default; invalid entries are recorded in `rejections` and never selectable. |
| `credentials.ts`     | Credential-reference parsing, the allowlisted `EnvSecretResolver`, and fail-closed resolution.                                                   |
| `errors.ts`          | Provider error classification, fixed safe messages, and `ProviderInvocationError`.                                                               |
| `usage.ts`           | Token estimation, provider usage sanitization, usage normalization, and `AiUsageRecord` assembly.                                                |
| `adapters/openai.ts` | First provider adapter: OpenAI-compatible Chat Completions.                                                                                      |
| `gateway.ts`         | `ModelGateway` execution engine and the `executeModelRequest` convenience wrapper.                                                               |

`index.ts` re-exports all of the above alongside the pre-existing routing API.

## 3. Routing Priority (Preserved)

The gateway does not re-implement routing. It builds `RoutingCandidate` values
from the registry and delegates selection to `routeRequest` in
`@fsts/cost-optimization`, which applies the mandatory priority order:

security > compliance > data classification > capability > quality >
reliability > latency > cost

Candidate eligibility fails closed when any of the following is missing or not
explicitly allowed:

- provider approval, lifecycle status, and health,
- model approval, lifecycle status, health, and suspension,
- data classification (checked against both the model's approved list and the
  provider's `maxDataClassification`),
- residency (checked against both the model's and the provider's
  `approvedRegions`),
- required capability,
- quality floor and latency ceiling,
- tenant / connected-system / environment scope.

## 4. Provider-Neutral Contracts

`ProviderAdapter` is the only interface the gateway uses to call a provider:

```ts
interface ProviderAdapter {
  readonly adapterId: string;
  supports(provider: { adapter: string }): boolean;
  complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse>;
}
```

`ProviderCallRequest` carries the provider/model identifiers, normalized
messages, optional generation controls, a correlation id, and an `AbortSignal`.
`ProviderInvocationContext` carries the resolved credential value and the
provider base URL. The adapter never reads registry state or environment
variables directly.

## 5. Registry

`ModelRegistry` validates every entry with Zod. Anything that fails validation
is pushed to `rejections` with a reason and is never selectable. Additional
invariants enforced at construction:

- a model must reference a registered provider,
- duplicate providers, models, and fallback policies are rejected,
- capability, classification, and region lists must be non-empty,
- fallback order entries are capped and attempts are bounded (`1..8`).

A fallback model is only ever considered when it appears in an explicit
fallback policy's `fallbackOrder`. There is no implicit fallback.

## 6. Fallback Handling

`buildFallbackPlan` constructs the ordered candidate list from the primary
selection plus the policy's allowlisted entries. Each fallback entry is
rejected (and recorded in `fallbackRejections`) when it:

- references an unregistered provider/model,
- would loop back to an already-attempted candidate,
- crosses providers when `allowCrossProvider` is false,
- crosses regions when `allowCrossRegion` is false,
- is otherwise ineligible under the routing rules.

`maxAttempts` (policy and request) is capped by `MAX_TOTAL_ATTEMPTS`, and
per-model retries are capped by `MAX_RETRIES_PER_MODEL`, so a fallback loop can
never run unbounded.

## 7. Timeouts, Cancellation, and Retries

- Each attempt runs under an `AbortController` whose signal is linked to the
  caller's signal and a timeout timer (`defaultTimeoutMs`, capped by
  `maxTimeoutMs`).
- A caller abort is terminal and returns status `cancelled` immediately.
- A timeout is classified as `timeout` and is retryable.
- Retries occur only when the failure is retryable, the request is marked
  `safeToRetry`, the per-model retry budget remains, and the total attempt
  budget remains.
- Request-level and configuration failures (`invalid_request`,
  `content_filtered`, `configuration_error`) are terminal and never fall back.

## 8. Error Classification and Redaction

`classifyProviderError` maps structural fields only — HTTP status, error name,
error code, and retry-after — to a normalized code. It never inspects or
interpolates the provider's raw error message. Every normalized error uses a
fixed safe message from `SAFE_MESSAGES`, so prompts, credentials, private
responses, and customer data cannot leak through an error.

The OpenAI-compatible adapter deliberately does not read or include the error
response body. Provider usage objects are sanitized to numeric and boolean
fields only; strings and empty nested objects are dropped.

## 9. Usage Normalization

`normalizeUsage` produces a `NormalizedUsage` with:

- `tokenSource`: `reported | estimated | mixed | unavailable`,
- estimated input/output tokens derived from message and completion text,
- provider-reported input/output/cached tokens when present,
- a sanitized copy of the raw provider usage.

When usage attribution is supplied on the request, `maybeBuildUsageRecord`
assembles an `AiUsageRecord` that is validated against `AiUsageRecordSchema`.
This produces a normalized record that Chat 3 can persist; this change does not
implement persistence or budgets.

## 10. Credentials

Providers are registered with a credential **reference**, never a value. The
default `EnvSecretResolver` resolves only references of the form
`env:MODEL_GATEWAY_<NAME>`. The `MODEL_GATEWAY_` prefix is required and a
non-empty suffix is enforced, so a crafted reference cannot read an unrelated
environment variable. Resolution fails closed with `MissingCredentialError`
when no value is available, and resolver errors are swallowed so a resolver bug
cannot leak secret material.

Credentials are never placed in results, errors, usage output, or logs. The
gateway test suite asserts that a fake credential never appears in the
serialized result and that no console logging occurs during a failure.

## 11. First Provider Adapter

`OpenAiCompatibleAdapter` speaks the OpenAI Chat Completions wire format over
HTTPS using an injected `fetch`. Tests inject a mock `fetch`, so automated
tests never touch the network. The adapter:

- posts to `${baseUrl}/chat/completions` with `stream: false`,
- maps messages and optional `max_tokens` / `temperature`,
- normalizes `choices[0].message.content`, `finish_reason`, `usage`
  (`prompt_tokens`, `completion_tokens`, `prompt_tokens_details.cached_tokens`),
  and the provider request id,
- maps `retry-after` headers to `retryAfterMs`,
- throws `ProviderInvocationError` with safe messages only.

## 12. Optional Live Smoke Test

Live provider connectivity is **not** exercised by automated tests and is not
claimed to work without credentials. An owner may optionally run a manual smoke
test by:

1. supplying a real key in an allowlisted environment variable such as
   `MODEL_GATEWAY_OPENAI_API_KEY`,
2. registering a provider whose `credentialRef` is
   `env:MODEL_GATEWAY_OPENAI_API_KEY` and whose `baseUrl` points at the
   approved endpoint,
3. calling the gateway with a real `OpenAiCompatibleAdapter`.

This is optional, credential-gated, and must never be committed or run in CI.

## 13. Capability Classification

| Capability                                           | Status                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Provider-neutral execution interface                 | Implemented                                                              |
| Model/provider registry with fail-closed validation  | Implemented                                                              |
| Routing priority reuse (security → cost)             | Implemented (integrated with `@fsts/cost-optimization`)                  |
| Explicit allowlisted fallback + loop prevention      | Implemented                                                              |
| Timeout, cancellation, bounded retries               | Implemented                                                              |
| Provider error classification and redaction          | Implemented                                                              |
| Token usage normalization + `AiUsageRecord` assembly | Implemented (persistence not started — Chat 3)                           |
| Credential reference resolution (env allowlist)      | Implemented                                                              |
| OpenAI-compatible adapter                            | Implemented; automated tests use mocked `fetch` (simulated connectivity) |
| Live provider connectivity                           | Not started — requires owner-supplied credentials                        |
| Signed ingress / service-identity auth               | Not started — Chat 1                                                     |
| Persistent budgets / usage ingestion                 | Not started — Chat 3                                                     |
| API Hub / Compliance Hub integration                 | Not started — Chat 4                                                     |
| QUALIVANTA / REGIVANTA integration                   | Not started — Chat 5                                                     |
| Frontend / Clerk / Vercel / production deployment    | Not started — out of scope                                               |
