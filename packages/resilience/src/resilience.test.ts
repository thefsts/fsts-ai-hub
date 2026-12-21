import { describe, expect, it } from "vitest";
import {
  CircuitBreaker,
  CircuitOpenError,
  DEFAULT_RETRY_POLICY,
  MAX_ATTEMPTS_CEILING,
  OperationTimeoutError,
  computeBackoffDelay,
  executeWithResilience,
  withTimeout,
  type RetryPolicy,
} from "./index.js";

class RetryableError extends Error {
  readonly code = "retryable";
}

class NonRetryableError extends Error {
  readonly code = "non_retryable";
}

const isRetryable = (error: unknown): boolean =>
  error instanceof RetryableError;

function fakeClock(start = 1_000): {
  now: () => number;
  advance: (ms: number) => void;
} {
  let current = start;
  return {
    now: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

describe("computeBackoffDelay", () => {
  const policy: RetryPolicy = {
    maxAttempts: 5,
    baseDelayMs: 100,
    maxDelayMs: 500,
    jitterRatio: 0.5,
  };

  it("grows exponentially from the base delay", () => {
    expect(computeBackoffDelay(policy, 1, () => 0)).toBe(100);
    expect(computeBackoffDelay(policy, 2, () => 0)).toBe(200);
    expect(computeBackoffDelay(policy, 3, () => 0)).toBe(400);
  });

  it("never exceeds maxDelayMs even with full jitter", () => {
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(computeBackoffDelay(policy, attempt, () => 1)).toBeLessThanOrEqual(
        500,
      );
    }
  });

  it("adds bounded jitter proportional to the base delay", () => {
    expect(computeBackoffDelay(policy, 1, () => 0.5)).toBe(125);
    expect(computeBackoffDelay(policy, 1, () => 1)).toBe(150);
  });

  it("clamps out-of-range random values", () => {
    expect(computeBackoffDelay(policy, 1, () => -5)).toBe(100);
    expect(computeBackoffDelay(policy, 1, () => 5)).toBe(150);
  });
});

describe("CircuitBreaker", () => {
  it("starts closed and allows requests", () => {
    const breaker = new CircuitBreaker({ name: "compliance" });
    const gate = breaker.canRequest();
    expect(gate.allowed).toBe(true);
    expect(gate.state).toBe("closed");
  });

  it("opens after the failure threshold and short-circuits", () => {
    const clock = fakeClock();
    const breaker = new CircuitBreaker({
      name: "compliance",
      failureThreshold: 2,
      cooldownMs: 1_000,
      now: clock.now,
    });
    breaker.onFailure();
    expect(breaker.snapshot().state).toBe("closed");
    breaker.onFailure();
    expect(breaker.snapshot().state).toBe("open");

    const gate = breaker.canRequest();
    expect(gate.allowed).toBe(false);
    expect(gate.retryAfterMs).toBe(1_000);
    expect(breaker.snapshot().totalShortCircuits).toBe(1);
  });

  it("transitions to half-open after the cooldown and closes on success", () => {
    const clock = fakeClock();
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 1,
      cooldownMs: 500,
      now: clock.now,
    });
    breaker.onFailure();
    expect(breaker.canRequest().allowed).toBe(false);

    clock.advance(500);
    const probe = breaker.canRequest();
    expect(probe.allowed).toBe(true);
    expect(probe.state).toBe("half_open");

    breaker.onSuccess();
    expect(breaker.snapshot().state).toBe("closed");
    expect(breaker.snapshot().consecutiveFailures).toBe(0);
  });

  it("re-opens immediately when a half-open probe fails", () => {
    const clock = fakeClock();
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 3,
      cooldownMs: 500,
      now: clock.now,
    });
    breaker.onFailure();
    breaker.onFailure();
    breaker.onFailure();
    clock.advance(500);
    expect(breaker.canRequest().state).toBe("half_open");
    breaker.onFailure();
    expect(breaker.snapshot().state).toBe("open");
    expect(breaker.canRequest().allowed).toBe(false);
  });

  it("limits concurrent half-open probes", () => {
    const clock = fakeClock();
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 1,
      cooldownMs: 100,
      halfOpenMaxProbes: 1,
      now: clock.now,
    });
    breaker.onFailure();
    clock.advance(100);
    expect(breaker.canRequest().allowed).toBe(true);
    const second = breaker.canRequest();
    expect(second.allowed).toBe(false);
    expect(second.state).toBe("half_open");
  });

  it("releases a probe without counting a failure", () => {
    const clock = fakeClock();
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 1,
      cooldownMs: 100,
      now: clock.now,
    });
    breaker.onFailure();
    clock.advance(100);
    expect(breaker.canRequest().allowed).toBe(true);
    breaker.releaseProbe();
    expect(breaker.snapshot().halfOpenInFlight).toBe(0);
    expect(breaker.snapshot().state).toBe("half_open");
    expect(breaker.canRequest().allowed).toBe(true);
  });

  it("resets to a clean closed state", () => {
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 1,
    });
    breaker.onFailure();
    expect(breaker.snapshot().state).toBe("open");
    breaker.reset();
    expect(breaker.snapshot().state).toBe("closed");
    expect(breaker.snapshot().consecutiveFailures).toBe(0);
  });
});

describe("executeWithResilience", () => {
  const noSleep = async (): Promise<void> => undefined;

  it("returns the first successful result without retrying", async () => {
    let calls = 0;
    const result = await executeWithResilience({
      operation: async () => {
        calls += 1;
        return "ok";
      },
      isRetryable,
      retry: DEFAULT_RETRY_POLICY,
      sleep: noSleep,
    });
    expect(result).toBe("ok");
    expect(calls).toBe(1);
  });

  it("retries retryable errors up to the configured attempts", async () => {
    let calls = 0;
    await expect(
      executeWithResilience({
        operation: async () => {
          calls += 1;
          throw new RetryableError("boom");
        },
        isRetryable,
        retry: {
          maxAttempts: 3,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(RetryableError);
    expect(calls).toBe(3);
  });

  it("clamps attempts to MAX_ATTEMPTS_CEILING to prevent retry storms", async () => {
    let calls = 0;
    await expect(
      executeWithResilience({
        operation: async () => {
          calls += 1;
          throw new RetryableError("boom");
        },
        isRetryable,
        retry: {
          maxAttempts: 99,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(RetryableError);
    expect(calls).toBe(MAX_ATTEMPTS_CEILING);
  });

  it("does not retry non-retryable errors", async () => {
    let calls = 0;
    await expect(
      executeWithResilience({
        operation: async () => {
          calls += 1;
          throw new NonRetryableError("bad request");
        },
        isRetryable,
        retry: {
          maxAttempts: 4,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(NonRetryableError);
    expect(calls).toBe(1);
  });

  it("records only retryable failures against the breaker", async () => {
    const breaker = new CircuitBreaker({
      name: "compliance",
      failureThreshold: 2,
    });
    await expect(
      executeWithResilience({
        operation: async () => {
          throw new NonRetryableError("bad request");
        },
        isRetryable,
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        breaker,
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(NonRetryableError);
    expect(breaker.snapshot().state).toBe("closed");
    expect(breaker.snapshot().totalFailures).toBe(0);
  });

  it("short-circuits without calling the operation while the breaker is open", async () => {
    const breaker = new CircuitBreaker({
      name: "compliance",
      failureThreshold: 1,
    });
    breaker.onFailure();
    let calls = 0;
    await expect(
      executeWithResilience({
        operation: async () => {
          calls += 1;
          return "ok";
        },
        isRetryable,
        retry: DEFAULT_RETRY_POLICY,
        breaker,
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(CircuitOpenError);
    expect(calls).toBe(0);
  });

  it("opens the breaker after repeated retryable failures", async () => {
    const breaker = new CircuitBreaker({
      name: "compliance",
      failureThreshold: 2,
    });
    await expect(
      executeWithResilience({
        operation: async () => {
          throw new RetryableError("boom");
        },
        isRetryable,
        retry: {
          maxAttempts: 2,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        breaker,
        sleep: noSleep,
      }),
    ).rejects.toBeInstanceOf(RetryableError);
    expect(breaker.snapshot().state).toBe("open");
  });

  it("reports attempt failures with retry decisions", async () => {
    const observed: Array<{ attempt: number; willRetry: boolean }> = [];
    await expect(
      executeWithResilience({
        operation: async () => {
          throw new RetryableError("boom");
        },
        isRetryable,
        retry: {
          maxAttempts: 2,
          baseDelayMs: 1,
          maxDelayMs: 10,
          jitterRatio: 0,
        },
        sleep: noSleep,
        onAttemptFailure: (failure) => {
          observed.push({
            attempt: failure.attempt,
            willRetry: failure.willRetry,
          });
        },
      }),
    ).rejects.toBeInstanceOf(RetryableError);
    expect(observed).toEqual([
      { attempt: 1, willRetry: true },
      { attempt: 2, willRetry: false },
    ]);
  });

  it("sleeps with bounded delays between attempts", async () => {
    const delays: number[] = [];
    await expect(
      executeWithResilience({
        operation: async () => {
          throw new RetryableError("boom");
        },
        isRetryable,
        retry: {
          maxAttempts: 3,
          baseDelayMs: 100,
          maxDelayMs: 150,
          jitterRatio: 0,
        },
        random: () => 0,
        sleep: async (ms) => {
          delays.push(ms);
        },
      }),
    ).rejects.toBeInstanceOf(RetryableError);
    expect(delays).toEqual([100, 150]);
  });
});

describe("withTimeout", () => {
  it("resolves when the promise settles in time", async () => {
    await expect(withTimeout(Promise.resolve("done"), 50)).resolves.toBe(
      "done",
    );
  });

  it("rejects with OperationTimeoutError when the promise is slow", async () => {
    const slow = new Promise<string>((resolve) =>
      setTimeout(() => resolve("late"), 100),
    );
    await expect(withTimeout(slow, 5, "too slow")).rejects.toBeInstanceOf(
      OperationTimeoutError,
    );
  });

  it("rejects immediately for non-positive timeouts", async () => {
    await expect(withTimeout(Promise.resolve("x"), 0)).rejects.toBeInstanceOf(
      OperationTimeoutError,
    );
  });
});
