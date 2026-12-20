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

| File                 | Responsibility                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `contracts.ts`       | Provider-neutral request/response contracts and the `ProviderAdapter` interface.                                                                                               |
| `registry.ts`        | Zod-validated provider, model, and fallback-policy registry. Deny-by-default; invalid entries are recorded in `rejections` and never selectable.                               |
| `endpoint-policy.ts` | Pure, DNS-free provider base URL validation: HTTPS-only, no embedded credentials, no SSRF destinations (loopback, private, link-local, multicast, metadata) for IPv4 and IPv6. |
| `credentials.ts`     | Credential-reference parsing, the allowlisted `EnvSecretResolver`, and fail-closed resolution.                                                                                 |
| `errors.ts`          | Provider error classification, fixed safe messages, and `ProviderInvocationError`.                                                                                             |
| `usage.ts`           | Token estimation, provider usage sanitization, usage normalization, and `AiUsageRecord` assembly.                                                                              |
| `adapters/openai.ts` | First provider adapter: OpenAI-compatible Chat Completions.                                                                                                                    |
| `gateway.ts`         | `ModelGateway` execution engine and the `executeModelRequest` convenience wrapper.                                                                                             |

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
- fallback order entries are capped and attempts are bounded (`1..8`),
- provider `baseUrl` values must pass `validateProviderBaseUrl` (see section 12).

Request input can never supply or override a provider base URL: the URL comes
only from the registered provider entry, and the adapter re-validates it before
every call as defense in depth.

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
- A timeout is classified as `timeout` and is retryable **only** when the
  trusted retry policy authorizes retries (see below).

### Retry trust boundary

Retries are **disabled by default**. The gateway never treats retries as safe
because a caller omitted a value. Retry authorization is a trusted, server-side
`ModelGatewayOptions.retryPolicy`:

```ts
interface TrustedRetryPolicy {
  allowRetries?: boolean; // default false
  maxRetriesPerModel?: number; // 0..2, default 0
  maxTotalAttempts?: number; // 1..5, default 1
}
```

The untrusted execution payload (`ModelExecutionRequest.maxRetries` and
`maxAttempts`) is treated as an upper-bound hint only: it can **reduce** the
trusted budget but can never enable retries, raise the per-model retry limit,
or raise the total attempt limit. There is no `safeToRetry` flag on the request
that an untrusted caller could set.

### Ambiguous outcomes

A timeout or a network failure is ambiguous: the provider may have processed the
request even though no response arrived. Attempts therefore record a
`result` from the `AttemptResult` union that separates confirmed failures from
ambiguous ones:

| `result`            | Meaning                                                            |
| ------------------- | ------------------------------------------------------------------ |
| `succeeded`         | Provider returned a valid response.                                |
| `confirmed_failed`  | Provider returned an explicit error response (e.g. HTTP 4xx/5xx).  |
| `cancelled`         | Caller aborted before completion.                                  |
| `timed_out_unknown` | Timeout with no response; provider may have processed the request. |
| `network_unknown`   | Network failure; provider may have processed the request.          |

Request-level and configuration failures (`invalid_request`,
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

Response bodies are bounded before parsing (see section 13). An oversized,
malformed, or structurally invalid response becomes a safe `provider_error`
whose message never contains the response body or any request content.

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

- validates the provider base URL against the endpoint policy before every call
  (HTTPS only, no SSRF destinations, no embedded credentials),
- posts to `${baseUrl}/chat/completions` with `stream: false`,
- maps messages and optional `max_tokens` / `temperature`,
- normalizes `choices[0].message.content`, `finish_reason`, `usage`
  (`prompt_tokens`, `completion_tokens`, `prompt_tokens_details.cached_tokens`),
  and the provider request id,
- maps `retry-after` headers to `retryAfterMs`,
- throws `ProviderInvocationError` with safe messages only.

### Supported OpenAI Chat Completions subset

Only the non-streaming Chat Completions subset is supported:

- request: `model`, `messages` (`system` / `user` / `assistant` roles with
  string content), `stream: false`, optional `max_tokens`, optional
  `temperature`,
- response: `id` (provider request id), `choices[0].message.content` (must be a
  string), `choices[0].finish_reason`, and `usage` (`prompt_tokens`,
  `completion_tokens`, `prompt_tokens_details.cached_tokens`).

Streaming, tools/function calling, multimodal content parts, and any other
fields are out of scope and are not sent or interpreted.

### Redirect policy

The adapter sets `redirect: "error"` on every request so the runtime never
follows a redirect while carrying the `Authorization` header. As defense in
depth it also rejects any `3xx` response explicitly without reading the body.
Redirects are never followed across origins, and no authentication header is
ever forwarded to an unapproved destination. If redirect support is added in
the future, every redirect destination must be re-validated against the
endpoint policy before the request continues.

### Response bounds

The adapter never calls an unbounded `response.json()`. It reads the response
body with a hard byte ceiling (`MAX_RESPONSE_BODY_BYTES = 1_000_000`): the
declared `content-length` is checked first, and streaming chunks are counted
while reading so an oversized body is cancelled and rejected before parsing.
The bounded text is then `JSON.parse`d inside a `try/catch` and structurally
validated; malformed JSON or an invalid shape becomes a safe `provider_error`
with no response content in the message.

### Test-only local base URL escape hatch

`OpenAiCompatibleAdapterOptions.allowLocalTestBaseUrl` permits a local or
insecure base URL **only** when an explicit `fetchImpl` test transport is
injected. It is ignored without an injected transport and is never set by the
gateway or production registry configuration. Production registry entries are
always validated by `validateProviderBaseUrl`.

## 12. Approved Endpoint Validation (SSRF Protection)

`validateProviderBaseUrl` in `endpoint-policy.ts` is a pure, deterministic,
DNS-free check applied at three layers: the registry schema (`superRefine`), the
adapter before every call, and the endpoint-policy unit tests. It:

- requires `https:` (rejects `http`, `ftp`, `file`, `ws`, and other schemes),
- rejects credentials embedded in the URL (`https://user:pass@host`),
- rejects localhost and cloud metadata hostnames (`localhost`,
  `localhost.localdomain`, `metadata`, `metadata.google.internal`,
  `metadata.goog`, `instance-data`, `instance-data.ec2.internal`) and private
  suffixes (`.localhost`, `.local`, `.internal`, `.home.arpa`),
- rejects single-label hostnames (a fully qualified name with a dot is required),
- rejects IPv4 loopback, private, link-local, unspecified, CGNAT, multicast,
  reserved, documentation, and broadcast ranges (including `127.0.0.0/8`,
  `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` and the
  `169.254.169.254` metadata address, `100.64.0.0/10` including
  `100.100.100.200`, and `>= 224.0.0.0`),
- rejects IPv6 loopback (`::1`), unspecified (`::`), unique-local (`fc00::/7`,
  including `fd00:ec2::254`), link-local (`fe80::/10`), multicast (`ff00::/8`),
  documentation (`2001:db8::/32`), and IPv4-mapped / IPv4-compatible / NAT64 /
  6to4 addresses that embed a blocked IPv4 address,
- rejects octal and hex obfuscated IPv4 forms and oversized or malformed URLs.

Because the check is DNS-free, it inspects only the literal host in the URL. A
hostname that resolves to a private address at request time is a deployment-level
concern handled by egress controls, not by this pure check.

## 13. Request and Response Limits

Documented server-side request bounds are enforced in `validateRequest` **before**
any credential is resolved or any adapter is called. A request that exceeds any
bound is blocked with `invalid_request`:

| Bound                               | Value         |
| ----------------------------------- | ------------- |
| Maximum messages                    | 64            |
| Maximum characters per message      | 32,000        |
| Maximum total request characters    | 128,000       |
| Maximum total request bytes (UTF-8) | 256,000       |
| Maximum requested output tokens     | 16,000        |
| Temperature range                   | 0..2 (finite) |
| Maximum correlation id length       | 128           |

### Model output ceiling

The effective output-token limit is always
`min(requested, selectedModel.maxOutputTokens)` (or
`min(requested, 16,000)` when the model registers no ceiling). When the request
omits `maxOutputTokens`, a safe server-side default of `1,024` is applied and
then clamped by the model ceiling. A request value can never override the
registered model ceiling.

### Response bounds

Provider responses are read with a hard byte ceiling before parsing (see
section 11). Oversized, malformed, or structurally invalid responses are
rejected safely without buffering or parsing unbounded input, and response
content is never placed in an error.

## 14. Cost-Reconciliation Handoff (Chat 3)

Every execution carries a stable, non-secret `executionId` (prefixed `exec_`).
Every provider attempt is recorded as an `AttemptRecord` containing:

- `executionId`, `attemptId` (prefixed `att_`), `correlationId`,
- `attempt` (1-based attempt number), `providerId`, `modelId`,
- `startedAt` and `completedAt` (ISO timestamps),
- `result` (`succeeded`, `confirmed_failed`, `cancelled`, `timed_out_unknown`,
  `network_unknown`),
- `errorCode`, `retryable`, `latencyMs`,
- `providerRequestId` when safely available (sanitized to a bounded safe
  character set).

Attempt records never contain prompts or response content, so Chat 3 can
deduplicate and reconcile ambiguous attempts (for example `timed_out_unknown`
or `network_unknown`) without persisting sensitive data. This change does **not**
implement Chat 3 persistence or budgets; it only provides the stable handoff
identifiers.

## 15. Optional Live Smoke Test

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

## 16. Capability Classification

| Capability                                           | Status                                                                   |
| ---------------------------------------------------- | ------------------------------------------------------------------------ |
| Provider-neutral execution interface                 | Implemented                                                              |
| Model/provider registry with fail-closed validation  | Implemented                                                              |
| Routing priority reuse (security → cost)             | Implemented (integrated with `@fsts/cost-optimization`)                  |
| Explicit allowlisted fallback + loop prevention      | Implemented                                                              |
| Timeout, cancellation, bounded retries               | Implemented                                                              |
| Trusted server-side retry policy (default no-retry)  | Implemented                                                              |
| Provider endpoint / SSRF validation (IPv4 + IPv6)    | Implemented                                                              |
| Redirect rejection while carrying credentials        | Implemented (`redirect: "error"` + explicit 3xx rejection)               |
| Request bounds + model output ceiling                | Implemented                                                              |
| Response body ceiling + structural validation        | Implemented                                                              |
| Stable attempt records for cost reconciliation       | Implemented (persistence not started — Chat 3)                           |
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
