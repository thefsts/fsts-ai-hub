# FSTS AI Hub — Phase 1B Model Gateway Reuse Audit and Consumer Fixture

Owner: Full Stack Tech & Solutions LLC
Status: Phase 1B, Chat 2 (audit + simulated consumer fixture)
Baseline candidate: `22e967337587aaa6417150533ac9a6f58d775c3b` (draft PR #9)

## 1. Purpose and Scope

This note records the Phase 1B audit of the Model Gateway's reusable,
provider-neutral code and the simulated consumer fixture prepared for
QUALIVANTA and REGIVANTA against the approved AI Hub interface.

The audit answers one question: which existing Model Gateway pieces can the
priority systems reuse without building a second gateway or activating a live
provider? The answer is: all of the provider-neutral adapter, cancellation,
timeout, retry, fallback, and usage-normalization code is reusable as-is. No
second gateway was created, and no live provider was activated.

Guardrails honored by this work:

- no live provider calls, no billing, no production data, no deployment, and no
  new spending;
- the AI Hub stays headless (no frontend, Clerk, Vercel, or production deploy);
- no merge and no branch deletion;
- no rebuild or re-merge of fixes already present by content in the candidate.

## 2. Reuse Verdict Summary

| Concern                                    | Location                                                                     | Verdict                     | Evidence                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Provider-neutral adapter contract          | `services/model-gateway/src/contracts.ts`                                    | Reuse as-is                 | `ProviderAdapter` is the single call interface; `gateway.ts` calls only `adapter.complete(...)`.                                |
| First concrete adapter (OpenAI-compatible) | `services/model-gateway/src/adapters/openai.ts`                              | Reuse as-is                 | Injected `fetch`, bounded response body, `redirect: "error"`, safe errors, credential never logged.                             |
| Cancellation                               | `services/model-gateway/src/gateway.ts` (`createAttemptSignal`)              | Reuse as-is                 | Caller `AbortSignal` is linked to each attempt; caller abort is terminal and returns `cancelled`.                               |
| Timeout                                    | `services/model-gateway/src/gateway.ts`                                      | Reuse as-is                 | Per-attempt `AbortController` + timer; timeout classified `timeout` (`timed_out_unknown`), retryable only under trusted policy. |
| Retry                                      | `services/model-gateway/src/gateway.ts` (`TrustedRetryPolicy`)               | Reuse as-is                 | Disabled by default; untrusted request values can only reduce the trusted budget.                                               |
| Fallback                                   | `services/model-gateway/src/gateway.ts` (`buildFallbackPlan`)                | Reuse as-is                 | Explicit allowlisted fallback policy only; loop prevention and attempt caps.                                                    |
| Usage normalization                        | `services/model-gateway/src/usage.ts`                                        | Reuse as-is                 | `normalizeUsage`, `sanitizeProviderUsage`, `estimateTokensFromText`, `estimateInputTokens`, `buildAiUsageRecord`.               |
| Per-attempt dispatch gate                  | `services/model-gateway/src/dispatch-gate.ts` + `convex/lib/dispatchGate.ts` | Reuse as-is (one boundary)  | Every initial call, retry, and fallback passes `authorizeAttempt` before the provider is invoked.                               |
| Production application caller              | `convex/providerExecution.ts`                                                | Reuse as-is (single caller) | The one place that constructs `ModelGateway`; bound to Convex; live providers OFF.                                              |

## 3. Provider-Neutral Adapter Contract

`ProviderAdapter` (in `contracts.ts`) is the only interface the gateway uses to
reach a provider:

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

`ProviderCallRequest` carries provider/model identifiers, normalized messages,
optional generation controls, a correlation id, and an `AbortSignal`.
`ProviderInvocationContext` carries the resolved credential value and the
provider base URL. The adapter never reads registry state or environment
variables directly, so a new provider is added by registering an adapter, not
by adding a second execution path.

The OpenAI-compatible adapter is the only concrete adapter in the candidate and
is exercised with an injected mock `fetch`. No live connectivity is claimed.

## 4. Cancellation and Timeout

Each attempt runs under an `AbortController` whose signal is linked to the
caller's signal and a per-attempt timeout timer (`defaultTimeoutMs`, capped by
`maxTimeoutMs`). A caller abort is terminal and returns status `cancelled`. A
timeout is classified as `timeout` and recorded as `timed_out_unknown` because
the provider may have processed the request before the deadline. Request-level
and configuration failures are terminal and never fall back.

## 5. Retry Trust Boundary

Retries are disabled by default. Retry authorization is a trusted, server-side
`ModelGatewayOptions.retryPolicy` (`allowRetries`, `maxRetriesPerModel`,
`maxTotalAttempts`). The untrusted execution payload (`maxRetries`,
`maxAttempts`) is treated as an upper-bound hint only: it can reduce the
trusted budget but can never enable retries or raise a limit. There is no
`safeToRetry` flag an untrusted caller could set.

## 6. Fallback Handling

Fallback only occurs when the request names an explicit, registered
`fallbackPolicyId`. `buildFallbackPlan` constructs the ordered candidate list
and rejects entries that reference unregistered providers/models, loop back to
an already-attempted candidate, cross providers/regions when not allowed, or
are otherwise ineligible. `maxAttempts` and per-model retries are capped so a
fallback loop cannot run unbounded.

## 7. Usage Normalization

`normalizeUsage` produces a `NormalizedUsage` with `tokenSource`
(`reported | estimated | mixed | unavailable`), estimated input/output tokens,
provider-reported input/output/cached tokens when present, and a sanitized copy
of the raw provider usage. `sanitizeProviderUsage` keeps only numeric and
boolean fields to a bounded depth and key shape. `buildAiUsageRecord` assembles
an `AiUsageRecord` validated against `AiUsageRecordSchema` for Chat 3 to
persist; the gateway itself does not persist usage or budgets.

## 8. One Dispatch Boundary

The candidate has exactly one dispatch boundary and one application caller:

- `services/model-gateway/src/dispatch-gate.ts` defines the
  `AttemptDispatchGate` contract (`reserveAttempt`, `markDispatched`,
  `settleAttempt`), `validateAttemptAuthorization`, and `buildAttemptIdentity`.
- `convex/lib/dispatchGate.ts` implements the production gate bound to Convex
  cost mutations (`reserveBudget`, `markAttemptDispatched`, `ingestUsage`).
- `convex/providerExecution.ts` (`executeProviderAttempt`) is the single
  internal action that constructs `ModelGateway`. It builds the production gate
  and uses `productionProviderRuntime()`, which returns an empty registry —
  live providers are OFF.

In `gateway.ts`, the per-attempt loop computes an `attemptKind` (`initial`,
`retry`, or `fallback`) and calls `authorizeAttempt` for every attempt before
`adapter.complete`. A denied attempt returns a `blocked` result with zero
additional provider calls; a denied attempt is never retried and never falls
back. This was verified in Phase 1A by driving the real gateway through the
production gate (`convex/dispatch-gate-coverage.test.ts`): initial calls,
retries, and fallbacks each receive their own reserve + dispatch, and a
reservation denial, incomplete reservation, dispatch-write failure, or missing
authorization yields zero provider calls.

## 9. Simulated Consumer Fixture (QUALIVANTA and REGIVANTA)

`convex/consumer-fixture.test.ts` drives the approved AI Hub interface
(`POST /v1/executions/authorize`) as a real consumer would: real ECDSA P-256
signatures, real request envelopes, the real Convex HTTP router, and real
persistence. It defines two named consumer profiles, each with its own
organization, tenant, connected system, service-identity key pair, and
workflow:

| Consumer   | Org / Tenant / System                                     | Key id                | Workflow                      |
| ---------- | --------------------------------------------------------- | --------------------- | ----------------------------- |
| QUALIVANTA | `org_qualivanta` / `tenant_qualivanta` / `sys_qualivanta` | `svc_qualivanta_0001` | `wf_qualivanta_certification` |
| REGIVANTA  | `org_regivanta` / `tenant_regivanta` / `sys_regivanta`    | `svc_regivanta_0001`  | `wf_regivanta_handoff`        |

Covered by the fixture:

- authorized requests for both consumers, with the receipt echoing the
  consumer's organization, tenant, connected system, environment, capability,
  and authorized scopes, and an attributed `execution.authorize.allowed` audit
  event;
- denial on a wrong signing key (401 `authentication_failed`,
  `invalid_signature`) with no nonce or idempotency state consumed;
- denial on a tampered payload whose digest no longer matches the signed body
  (401 `authentication_failed`, `body_digest_mismatch`);
- replay denial on a reused nonce (401 `replay_detected`);
- denial when the identity lacks the requested capability scope (403
  `authorization_denied`, `missing_scope`);
- tenant isolation in both directions: neither consumer can act for the other's
  tenant (403 `authorization_denied`, `tenant_not_allowed`);
- environment binding: a consumer claiming a different environment than its
  identity is denied (`environment_not_allowed`);
- global emergency stop denying both consumers (`emergency_stop`,
  `global_stop`) and recovery after lift;
- tenant-scoped emergency stop denying one consumer (`tenant_suspended`) while
  the other consumer is unaffected.

### Approval and budget limits: contract-level only

Approval and budget limits are **not** enforced at the ingress authorization
boundary in this candidate. The ingress emits `allow`/`deny` receipts and does
not consult budgets or an approval queue. The fixture asserts the approved
contract shape supports an approval decision (`require_approval`) and a cost
ceiling (`effectiveMaximumCostMicros`), and separately asserts the current
ingress behavior — an allow receipt that does not carry approval or
budget-ceiling fields, and an over-limit `maximumCostMicros` that is not
rejected. This documents the gap without overclaiming coverage. The gap is
owned by the approvals (Chat 4) and cost (Chat 3) lanes.

### How to run

```bash
npx vitest run --config vitest.config.convex.mts convex/consumer-fixture.test.ts
```

## 10. Gaps and Ownership

| Gap                                        | Owner                              | Note                                                                                                             |
| ------------------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Live provider activation                   | Not in scope                       | `productionProviderRuntime()` returns an empty registry; live providers stay OFF.                                |
| Approval and budget enforcement at ingress | Chat 4 (approvals) / Chat 3 (cost) | Contract supports it; ingress does not enforce it yet.                                                           |
| Consumer producer repositories             | Chat 5                             | QUALIVANTA/REGIVANTA connectors stay disabled by default; producer repos are not resolvable from this workspace. |
| Second gateway                             | Not created                        | The single dispatch boundary is preserved.                                                                       |

## 11. Test Evidence

- Convex suite: 15 files, 195 tests passing (includes the 10-test consumer
  fixture and the 8-test Phase 1A dispatch-gate coverage).
- Model Gateway package: 8 files, 94 tests passing.
- No live network calls: the adapter tests inject a mock `fetch`; the consumer
  fixture uses real ECDSA signatures and real Convex persistence with no
  external calls.
