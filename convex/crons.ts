/**
 * FSTS AI Hub — scheduled maintenance.
 *
 * The reservation expiry sweep is the ONLY scheduled job. It is the trigger
 * that makes the budget-hold semantics real:
 *
 *   - an UNDISPATCHED reservation past its TTL is expired and its budget is
 *     released (the attempt never reached a provider);
 *   - a DISPATCHED reservation past its TTL with no settlement is expired but
 *     flagged `settlementHold: true`, so the budget stays held until a late
 *     usage record settles it or an authorized operator clears the hold with
 *     the `ai:cost:hold:clear` scope and a justification.
 *
 * Without this trigger, an abandoned reservation would only be released when
 * someone remembered to run the sweep. The sweep runs every five minutes;
 * reservations default to a 15-minute TTL.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "expire abandoned budget reservations",
  { minutes: 5 },
  internal.cost.reservations.expireReservations,
  {},
);

export default crons;
