/**
 * FSTS AI Hub — Resilience primitives.
 *
 * Hub connectors call systems the AI Hub does not control. Every call is
 * therefore bounded: a hard attempt ceiling, a bounded exponential backoff with
 * jitter, and a circuit breaker that stops traffic to a failing dependency
 * instead of amplifying the failure into a retry storm.
 *
 * These primitives are deterministic and injectable (`now`, `sleep`, `random`)
 * so that retry and breaker behavior is testable without real time passing.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

/** Absolute ceiling on attempts, regardless of what a caller configures. */
export const MAX_ATTEMPTS_CEILING = 5;

/** Circuit breaker states. */
export type CircuitState = "closed" | "open" | "half_open";

/** Raised when the circuit breaker refuses a request. */
export class CircuitOpenError extends Error {
  readonly code = "circuit_open";
  readonly retryAfterMs: number;
  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = "CircuitOpenError";
    this.retryAfterMs = retryAfterMs;
  }
}

/** Raised when an operation exceeds its timeout. */
export class OperationTimeoutError extends Error {
  readonly code = "timeout";
  constructor(message: string) {
    super(message);
    this.name = "OperationTimeoutError";
  }
}

export interface CircuitBreakerOptions {
  /** Stable name for logs and health reports. */
  name: string;
  /** Consecutive retryable failures required to open the circuit. */
  failureThreshold?: number;
  /** How long the circuit stays open before a single probe is allowed. */
  cooldownMs?: number;
  /** Concurrent probes allowed while half-open. */
  halfOpenMaxProbes?: number;
  /** Injectable clock (epoch ms). */
  now?: () => number;
}

/** A point-in-time view of breaker state, safe to log. */
export interface CircuitSnapshot {
  readonly name: string;
  readonly state: CircuitState;
  readonly consecutiveFailures: number;
  readonly openedAt?: number;
  readonly lastFailureAt?: number;
  readonly lastSuccessAt?: number;
  readonly totalFailures: number;
  readonly totalSuccesses: number;
  readonly totalShortCircuits: number;
  readonly halfOpenInFlight: number;
}

/** Result of asking the breaker whether a request may proceed. */
export interface CircuitGate {
  readonly allowed: boolean;
  readonly state: CircuitState;
  readonly reason: string;
  readonly retryAfterMs?: number;
}

/**
 * A bounded circuit breaker.
 *
 * - `closed`   — requests flow; consecutive retryable failures are counted.
 * - `open`     — requests are refused until the cooldown elapses.
 * - `half_open` — a bounded number of probes are allowed; one success closes
 *   the circuit, one failure re-opens it.
 *
 * Non-retryable failures (e.g. a 400 validation error) must not trip the
 * breaker; callers signal that by calling `releaseProbe()` instead of
 * `onFailure()`.
 */
export class CircuitBreaker {
  private readonly name: string;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;
  private readonly halfOpenMaxProbes: number;
  private readonly now: () => number;

  private state: CircuitState = "closed";
  private consecutiveFailures = 0;
  private openedAt: number | undefined;
  private lastFailureAt: number | undefined;
  private lastSuccessAt: number | undefined;
  private totalFailures = 0;
  private totalSuccesses = 0;
  private totalShortCircuits = 0;
  private halfOpenInFlight = 0;

  constructor(options: CircuitBreakerOptions) {
    this.name = options.name;
    this.failureThreshold = Math.max(1, options.failureThreshold ?? 5);
    this.cooldownMs = Math.max(1, options.cooldownMs ?? 30_000);
    this.halfOpenMaxProbes = Math.max(1, options.halfOpenMaxProbes ?? 1);
    this.now = options.now ?? (() => Date.now());
  }

  /** Ask whether a request may proceed. Transitions open -> half_open. */
  canRequest(): CircuitGate {
    const now = this.now();
    if (this.state === "open") {
      const elapsed = now - (this.openedAt ?? now);
      if (elapsed >= this.cooldownMs) {
        this.state = "half_open";
        this.halfOpenInFlight = 1;
        return {
          allowed: true,
          state: this.state,
          reason: "circuit half-open: probe allowed",
        };
      }
      this.totalShortCircuits += 1;
      const retryAfterMs = Math.max(0, this.cooldownMs - elapsed);
      return {
        allowed: false,
        state: this.state,
        reason: "circuit open: dependency is failing",
        retryAfterMs,
      };
    }
    if (this.state === "half_open") {
      if (this.halfOpenInFlight >= this.halfOpenMaxProbes) {
        this.totalShortCircuits += 1;
        return {
          allowed: false,
          state: this.state,
          reason: "circuit half-open: probe already in flight",
          retryAfterMs: this.cooldownMs,
        };
      }
      this.halfOpenInFlight += 1;
      return {
        allowed: true,
        state: this.state,
        reason: "circuit half-open: probe allowed",
      };
    }
    return { allowed: true, state: this.state, reason: "circuit closed" };
  }

  /** Record a successful call. Closes the circuit. */
  onSuccess(): void {
    this.totalSuccesses += 1;
    this.consecutiveFailures = 0;
    this.state = "closed";
    this.openedAt = undefined;
    this.halfOpenInFlight = 0;
    this.lastSuccessAt = this.now();
  }

  /** Record a retryable failure. Opens the circuit at the threshold. */
  onFailure(): void {
    const now = this.now();
    this.totalFailures += 1;
    this.consecutiveFailures += 1;
    this.lastFailureAt = now;
    if (this.state === "half_open") {
      this.state = "open";
      this.openedAt = now;
      this.halfOpenInFlight = 0;
      return;
    }
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.state = "open";
      this.openedAt = now;
    }
  }

  /**
   * Release a half-open probe without judging the dependency (used when the
   * failure was a caller-side, non-retryable error).
   */
  releaseProbe(): void {
    if (this.state === "half_open" && this.halfOpenInFlight > 0) {
      this.halfOpenInFlight -= 1;
    }
  }

  /** Reset to a clean closed state (operator action only). */
  reset(): void {
    this.state = "closed";
    this.consecutiveFailures = 0;
    this.openedAt = undefined;
    this.halfOpenInFlight = 0;
  }

  snapshot(): CircuitSnapshot {
    return {
      name: this.name,
      state: this.state,
      consecutiveFailures: this.consecutiveFailures,
      ...(this.openedAt === undefined ? {} : { openedAt: this.openedAt }),
      ...(this.lastFailureAt === undefined
        ? {}
        : { lastFailureAt: this.lastFailureAt }),
      ...(this.lastSuccessAt === undefined
        ? {}
        : { lastSuccessAt: this.lastSuccessAt }),
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
      totalShortCircuits: this.totalShortCircuits,
      halfOpenInFlight: this.halfOpenInFlight,
    };
  }
}

/** Bounded retry policy. */
export interface RetryPolicy {
  /** Total attempts, including the first. Clamped to MAX_ATTEMPTS_CEILING. */
  readonly maxAttempts: number;
  /** Base delay before the second attempt. */
  readonly baseDelayMs: number;
  /** Upper bound on any single delay. */
  readonly maxDelayMs: number;
  /** Fraction of the delay added as jitter, in [0, 1]. */
  readonly jitterRatio: number;
}

/** Conservative default: two attempts, short bounded backoff. */
export const DEFAULT_RETRY_POLICY: RetryPolicy = Object.freeze({
  maxAttempts: 2,
  baseDelayMs: 250,
  maxDelayMs: 2_000,
  jitterRatio: 0.2,
});

/**
 * Compute the delay before the next attempt. `attempt` is 1-based (the attempt
 * that just failed). The result is always bounded by `maxDelayMs`.
 */
export function computeBackoffDelay(
  policy: RetryPolicy,
  attempt: number,
  random: () => number = Math.random,
): number {
  const exponent = Math.max(0, attempt - 1);
  const base = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** exponent);
  const jitterRatio = Math.min(1, Math.max(0, policy.jitterRatio));
  const jitter = base * jitterRatio * Math.min(1, Math.max(0, random()));
  return Math.min(policy.maxDelayMs, Math.round(base + jitter));
}

/** Details of a failed attempt, passed to the optional observer. */
export interface AttemptFailure {
  readonly attempt: number;
  readonly error: unknown;
  readonly willRetry: boolean;
}

export interface ResilienceOptions<T> {
  /** The operation to attempt. Receives the 1-based attempt number. */
  operation: (attempt: number) => Promise<T>;
  /** Only retryable errors are retried and counted against the breaker. */
  isRetryable: (error: unknown) => boolean;
  retry: RetryPolicy;
  breaker?: CircuitBreaker;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onAttemptFailure?: (failure: AttemptFailure) => void;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Execute an operation with bounded retries and an optional circuit breaker.
 *
 * Guarantees:
 * - never more than `min(retry.maxAttempts, MAX_ATTEMPTS_CEILING)` attempts;
 * - no attempt is made while the breaker is open;
 * - only errors the caller classifies as retryable are retried or counted as
 *   dependency failures;
 * - the delay between attempts is bounded and jittered.
 */
export async function executeWithResilience<T>(
  options: ResilienceOptions<T>,
): Promise<T> {
  const maxAttempts = Math.max(
    1,
    Math.min(Math.floor(options.retry.maxAttempts), MAX_ATTEMPTS_CEILING),
  );
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    if (options.breaker) {
      const gate = options.breaker.canRequest();
      if (!gate.allowed) {
        throw new CircuitOpenError(
          `${options.breaker.snapshot().name}: ${gate.reason}`,
          gate.retryAfterMs ?? 0,
        );
      }
    }

    try {
      const result = await options.operation(attempt);
      options.breaker?.onSuccess();
      return result;
    } catch (error) {
      const retryable = options.isRetryable(error);
      if (retryable) {
        options.breaker?.onFailure();
      } else {
        // A caller-side error says nothing about dependency health.
        options.breaker?.releaseProbe();
      }
      const willRetry = retryable && attempt < maxAttempts;
      options.onAttemptFailure?.({ attempt, error, willRetry });
      if (!willRetry) throw error;
      await sleep(computeBackoffDelay(options.retry, attempt, random));
    }
  }

  // Unreachable: the loop either returns or throws.
  throw new Error("resilience: attempt loop exhausted without a result");
}

/**
 * Await a promise with a hard timeout. The timer is always cleared so a fast
 * success never leaves a dangling handle.
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message = "operation timed out",
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new OperationTimeoutError(message);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new OperationTimeoutError(message)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
