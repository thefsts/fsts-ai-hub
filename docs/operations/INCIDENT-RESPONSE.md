# FSTS AI Hub — Incident Response

Owner: Full Stack Tech & Solutions LLC
Status: Foundation (Phase 1)

## 1. Purpose

This document defines how the FSTS AI Hub team responds to security, safety, and
cost incidents. It covers detection, triage, containment, eradication, recovery,
and post-incident review.

## 2. Incident Categories

- **Security incident.** Unauthorized access, credential exposure, isolation
  breach, or audit tampering.
- **Safety incident.** An AI action that caused or nearly caused harm.
- **Compliance incident.** A policy or regulatory violation.
- **Cost incident.** A runaway cost event or budget breach.
- **Availability incident.** A service outage or degradation.

## 3. Severity Levels

- **SEV-1.** Active harm, active data exposure, or a global safety failure.
- **SEV-2.** Confirmed compromise or a serious control failure without active
  harm.
- **SEV-3.** Limited impact or a near miss.
- **SEV-4.** Minor issue or a policy deviation.

## 4. Response Phases

### 4.1 Detection

- Automated alerts (Cost Guard, health checks, audit anomalies).
- Human reports (see `SECURITY.md` for vulnerability reporting).
- External notification.

### 4.2 Triage

- Assign a severity.
- Identify affected tenants, systems, and AI identities.
- Preserve evidence (audit records, logs, correlation IDs).

### 4.3 Containment

- Use the emergency controls in `docs/operations/EMERGENCY-SHUTDOWN.md`.
- Suspend the affected scope or engage the global emergency stop.
- Revoke and rotate any exposed credentials.

### 4.4 Eradication

- Identify and fix the root cause.
- Add or strengthen a control to prevent recurrence.
- Add a regression test.

### 4.5 Recovery

- Lift suspensions only after the root cause is fixed.
- Verify isolation, policy, and audit integrity.
- Monitor closely after recovery.

### 4.6 Post-Incident Review

- Write a blameless post-incident review.
- Record timeline, impact, root cause, and corrective actions.
- Track corrective actions to completion.

## 5. Evidence Preservation

- Audit records are tamper-evident and exportable.
- Correlation and trace IDs link related events.
- Evidence is retained per its retention classification; legal hold overrides
  normal deletion.

## 6. Communication

- Internal communication is coordinated by the incident lead.
- External communication (customers, regulators) requires human approval per
  `docs/governance/HUMAN-APPROVALS.md`.
- Emergency communications require human approval.

## 7. Credential Exposure

If credentials are exposed, follow `docs/security/SECRET-MANAGEMENT.md`: stop,
report, revoke, rotate, purge, and review. For a service identity, revoke the
exposed key ID immediately (`serviceIdentities.revoke`, terminal), register a
successor, and update the service to the new key. The Hub stores only public
verification keys, so a database read does not yield signing capability; the
exposure risk is the service's own private key.

## 8. Ingress Denial Reason Codes

The governed ingress (`POST /v1/executions/authorize`) records a specific audit
reason code for every denial while returning only a normalized error code to the
caller. Denial reasons include: `invalid_contract`, `method_mismatch`,
`path_mismatch`, `unsupported_algorithm`, `payload_too_large`,
`unsupported_media_type`, `body_digest_mismatch`, `unknown_service_identity`,
`algorithm_mismatch`, `invalid_signature`, `identity_expired`,
`identity_revoked`, `identity_disabled`, `identity_suspended`,
`identity_emergency_suspended`, `key_rotation_expired`, `stale_timestamp`,
`future_timestamp`, `replay_detected`, `idempotency_conflict`, `unknown_tenant`,
`unknown_connected_system`, `tenant_not_allowed`,
`connected_system_not_allowed`, `environment_not_allowed`, `missing_scope`,
`rate_limited`, `global_stop`, `tenant_suspended`, `system_suspended`, and
`internal_error`. Accepted requests record `authorized` or `idempotency_replay`.

## 9. Current Implementation Status

The controls referenced here (suspension, emergency stop, audit integrity,
redaction, Cost Guard) are **implemented and tested** at the library level. The
Phase 2 Chat 1 ingress additionally persists emergency controls, service-identity
lifecycle, nonce/idempotency/rate-limit state, and audit events in Convex and is
**implemented and tested** in the repository. It is **not deployed** and **not
live-verified**. The operational runbook, on-call rotation, and alerting
integrations are **not started** and are later Phase 2 concerns.
