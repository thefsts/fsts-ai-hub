# Batch 009 — Addendum 021 — P0-03: QUALIVANTA Failing Provider-Lifecycle Tests

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Repository:** `thefsts/qualivanta`
**Candidate branch:** `fix/batch009-addendum016-qualivanta-convex-deploy` (PR #101, head `f42e285`)
**Status:** Root cause identified and repair scope prepared. **Not applied** — awaiting owner authorization.

---

## 1. Summary of the failure

The QUALIVANTA CI job `Chat 4 QA Capabilities` → step `Run provider and orchestration suite`
(run `52576704223`, head `f42e285`) reported **948 passed, 4 failed**. All four failures are in
`apps/platform/tests/providers/provider-lifecycle.spec.ts`, in the block
`describe("durable lifecycle evidence is authoritative")`.

Every failing assertion expected the provider state to be promoted to `production_verified`
(or `connectivity_verified` for a non-production probe) and instead received `configured`.

## 2. Root cause

The four failing tests are **wall-clock time bombs**. They build durable evidence with the
shared helper `makeDurable()`, whose default fixture timestamp is hard-coded:

```ts
recordedAt: Date.parse("2026-12-22T00:00:00.000Z");
```

They then call `deriveProviderLifecycle(...)` **without pinning the injectable `now` clock**.
`deriveProviderLifecycle` defaults `now` to `Date.now()`. The freshness window is:

```ts
export const PROVIDER_EVIDENCE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
```

and `evidenceAgeState(checkedAt, now, maxAgeMs)` returns `"stale"` when
`now - parsed > maxAgeMs`. On 2026-12-29 the fixture is already **7 days 20 hours old**, so the
durable evidence is classified `stale`, and the function deliberately fails closed:

```ts
if (age !== "fresh") {
  return make(
    "configured",
    "The most recent durable probe is stale (older than 7 day(s)); ...",
    {
      evidenceSource: "durable",
      authoritative: false,
    },
  );
}
```

This is **correct production behaviour** — stale evidence must never promote a provider. The
defect is purely in the tests: they assert a promotion while relying on the real system clock
to stay inside a 7-day window that has now elapsed. The suite already contains the same
correction pattern for a sibling test, which carries an explicit comment:

```ts
// Pin the clock: the fixture run is dated 2026-12-21 and evidence is
// only fresh for 7 days, so an unpinned `Date.now()` makes this test
// start failing purely as wall-clock time advances.
now: Date.parse("2026-12-22T00:00:00.000Z"),
```

The durable-evidence tests simply omitted the same `now` pin.

### 2.1 Live reproduction

Executed the real `deriveProviderLifecycle` against the fixture (2026-12-29T20:33Z):

```
unpinned now => configured | The most recent durable probe is stale (older than 7 day(s)); re-run the controlled probe.
pinned now   => production_verified | A durable controlled probe passed against the production environment.
```

This confirms the failure is caused solely by the un-pinned clock, and that the production
code path is sound.

## 3. The four failing tests

| #   | Test name                                                                       | Line (approx.) | Pins `now`? | Expected                |
| --- | ------------------------------------------------------------------------------- | -------------- | ----------- | ----------------------- |
| 1   | `a durable passed probe promotes the provider to production_verified`           | ~386           | No          | `production_verified`   |
| 2   | `a durable non-production probe promotes the provider to connectivity_verified` | ~408           | No          | `connectivity_verified` |
| 3   | `durable evidence outranks a local file`                                        | ~450           | No          | `production_verified`   |
| 4   | `buildProviderLifecycleReport threads durable evidence and runtime environment` | ~524           | No          | `production_verified`   |

Two other durable tests in the same block (`a dry-run durable row never promotes the provider`,
`a durable row that did not pass never promotes the provider`) are also un-pinned but assert
`configured`, so they pass regardless of staleness. The trust-boundary tests
(`a self-asserted durable pass never promotes…`, `…missing provenance…`) already pin
`now: Date.parse("2026-12-23T00:00:00.000Z")` and pass. The staleness and future-dated
regression tests (`a stale attested durable pass does not promote the provider`,
`a future-dated attested durable pass does not promote the provider`) already exist and pin
`now`, so the fail-closed behaviour is covered.

## 4. Exact repair scope (for owner authorization)

**Production code: no change.** `deriveProviderLifecycle`, `evidenceAgeState`, and
`PROVIDER_EVIDENCE_MAX_AGE_MS` are correct and must not be weakened. Weakening the staleness
check to make the tests pass would be manufacturing a successful verification state and is
explicitly rejected.

**Test code: pin the clock in the four failing tests only.** Add
`now: Date.parse("2026-12-22T00:00:00.000Z")` (matching the fixture `recordedAt`) to each of the
four `deriveProviderLifecycle(...)` / `buildProviderLifecycleReport(...)` calls. This mirrors
the existing precedent in the same file and restores determinism without changing any
assertion.

Illustrative diff (one of the four):

```diff
   test("a durable passed probe promotes the provider to production_verified", () => {
     const configuration = verifySentryConfiguration(FULL_ENV);
     const status = deriveProviderLifecycle({
       provider: "sentry",
       configuration,
       durableEvidence: [makeDurable()],
       runtimeEnvironment: "production",
+      now: Date.parse("2026-12-22T00:00:00.000Z"),
     });
     expect(status.state).toBe("production_verified");
```

The same one-line addition applies to the other three tests (with
`now: Date.parse("2026-12-22T00:00:00.000Z")`). For test #4 the `now` is passed into
`buildProviderLifecycleReport({...})`.

## 5. Regression tests to add alongside the repair

To prevent the time-bomb class from recurring and to lock the behaviour, add:

1. **Determinism guard** — a test that asserts the durable-promotion tests are clock-pinned,
   e.g. by asserting `deriveProviderLifecycle` with the pinned `now` returns
   `production_verified`, and with `now = recordedAt + PROVIDER_EVIDENCE_MAX_AGE_MS + 1`
   returns `configured` with `detail` containing `stale`.
2. **Boundary test** — `now = recordedAt + PROVIDER_EVIDENCE_MAX_AGE_MS` is still `fresh`
   (inclusive boundary), and `+ 1 ms` is `stale`.
3. **No-regression assertion** — verify `authoritative === false` and `evidenceSource === "durable"`
   on the stale path (already asserted in the existing stale test; keep it).

These are additive; they do not weaken or delete any existing assertion.

## 6. Verification after the repair (expected)

- `apps/platform/tests/providers/provider-lifecycle.spec.ts` → 952 passed, 0 failed.
- No change to any other test file.
- CI job `Chat 4 QA Capabilities` should turn green.

## 7. Owner-only actions

- Authorize the one-line-per-test `now` pin in the four tests (or authorize Chat 1 to commit it).
- No production deployment, no merge, no secret change is involved.

## 8. Evidence

- File: `apps/platform/tests/providers/provider-lifecycle.spec.ts` (lines ~380–600).
- File: `apps/platform/lib/providers/provider-lifecycle.ts`
  (`PROVIDER_EVIDENCE_MAX_AGE_MS` line 175, `evidenceAgeState` line 180,
  durable branch line 452–487).
- CI run `52576704223` (job `qa-capabilities`), head `f42e285`.
- Reproduction output recorded 2026-12-29T20:33Z (see §2.1).
