/**
 * FSTS AI Hub — Provider price versions (append-only).
 *
 * Pricing is versioned so historical cost calculations remain reproducible
 * after a provider changes its prices. A new price is always a new row with a
 * later `effectiveAt`; an existing (provider, model, effectiveAt) version is
 * never overwritten.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import {
  actorValidator,
  assertNonNegativeSafeInteger,
  writeAuditEvent,
} from "./lib";

/**
 * Append a new provider price version. Internal only.
 *
 * An AI agent actor is rejected: an AI must not be able to set the prices its
 * own usage is measured against. Existing versions are immutable.
 */
export const addPriceVersion = internalMutation({
  args: {
    actor: actorValidator,
    price: v.object({
      providerKey: v.string(),
      modelKey: v.string(),
      currency: v.string(),
      inputMicrosPerMillionTokens: v.number(),
      outputMicrosPerMillionTokens: v.number(),
      cachedInputMicrosPerMillionTokens: v.optional(v.number()),
      effectiveAt: v.number(),
      expiresAt: v.optional(v.number()),
      source: v.string(),
      verifiedAt: v.number(),
    }),
  },
  returns: v.object({
    status: v.union(
      v.literal("created"),
      v.literal("conflict"),
      v.literal("denied"),
    ),
    reasonCode: v.string(),
    priceVersionId: v.optional(v.id("providerPriceVersions")),
  }),
  handler: async (ctx, args) => {
    const { actor, price } = args;
    const occurredAt = Date.now();

    if (actor.actorType === "ai_agent") {
      await writeAuditEvent(ctx, {
        correlationId: actor.correlationId,
        eventType: "cost.price_version_denied",
        actorType: "service",
        actorKey: actor.actorKey,
        outcome: "denied",
        reasonCode: "agent_cannot_modify_pricing",
        occurredAt,
      });
      return {
        status: "denied" as const,
        reasonCode: "agent_cannot_modify_pricing",
      };
    }

    if (
      price.providerKey.length === 0 ||
      price.modelKey.length === 0 ||
      price.source.length === 0
    ) {
      return {
        status: "denied" as const,
        reasonCode: "incomplete_price_version",
      };
    }
    if (!/^[A-Z]{3}$/.test(price.currency)) {
      return { status: "denied" as const, reasonCode: "invalid_currency" };
    }
    try {
      assertNonNegativeSafeInteger(
        price.inputMicrosPerMillionTokens,
        "inputMicrosPerMillionTokens",
      );
      assertNonNegativeSafeInteger(
        price.outputMicrosPerMillionTokens,
        "outputMicrosPerMillionTokens",
      );
      if (price.cachedInputMicrosPerMillionTokens !== undefined) {
        assertNonNegativeSafeInteger(
          price.cachedInputMicrosPerMillionTokens,
          "cachedInputMicrosPerMillionTokens",
        );
      }
      assertNonNegativeSafeInteger(price.effectiveAt, "effectiveAt");
      assertNonNegativeSafeInteger(price.verifiedAt, "verifiedAt");
      if (price.expiresAt !== undefined) {
        assertNonNegativeSafeInteger(price.expiresAt, "expiresAt");
        if (price.expiresAt <= price.effectiveAt) {
          return {
            status: "denied" as const,
            reasonCode: "invalid_price_effective_window",
          };
        }
      }
    } catch {
      return {
        status: "denied" as const,
        reasonCode: "invalid_price_version_values",
      };
    }

    const existing = await ctx.db
      .query("providerPriceVersions")
      .withIndex("by_provider_key_and_model_key_and_effective_at", (q) =>
        q
          .eq("providerKey", price.providerKey)
          .eq("modelKey", price.modelKey)
          .eq("effectiveAt", price.effectiveAt),
      )
      .first();
    if (existing) {
      await writeAuditEvent(ctx, {
        correlationId: actor.correlationId,
        eventType: "cost.price_version_conflict",
        actorType: actor.actorType === "human" ? "human" : "system",
        actorKey: actor.actorKey,
        outcome: "denied",
        reasonCode: "price_version_already_exists",
        occurredAt,
      });
      return {
        status: "conflict" as const,
        reasonCode: "price_version_already_exists",
        priceVersionId: existing._id,
      };
    }

    const doc: {
      providerKey: string;
      modelKey: string;
      currency: string;
      inputMicrosPerMillionTokens: number;
      outputMicrosPerMillionTokens: number;
      cachedInputMicrosPerMillionTokens?: number;
      effectiveAt: number;
      expiresAt?: number;
      source: string;
      verifiedAt: number;
    } = {
      providerKey: price.providerKey,
      modelKey: price.modelKey,
      currency: price.currency,
      inputMicrosPerMillionTokens: price.inputMicrosPerMillionTokens,
      outputMicrosPerMillionTokens: price.outputMicrosPerMillionTokens,
      effectiveAt: price.effectiveAt,
      source: price.source,
      verifiedAt: price.verifiedAt,
    };
    if (price.cachedInputMicrosPerMillionTokens !== undefined) {
      doc.cachedInputMicrosPerMillionTokens =
        price.cachedInputMicrosPerMillionTokens;
    }
    if (price.expiresAt !== undefined) doc.expiresAt = price.expiresAt;

    const priceVersionId = await ctx.db.insert("providerPriceVersions", doc);
    await writeAuditEvent(ctx, {
      correlationId: actor.correlationId,
      eventType: "cost.price_version_added",
      actorType: actor.actorType === "human" ? "human" : "system",
      actorKey: actor.actorKey,
      outcome: "allowed",
      reasonCode: "price_version_created",
      metadata: {
        providerKey: price.providerKey,
        modelKey: price.modelKey,
        effectiveAt: price.effectiveAt,
        priceVersionId,
      },
      occurredAt,
    });
    return {
      status: "created" as const,
      reasonCode: "price_version_created",
      priceVersionId,
    };
  },
});

/**
 * Resolve the price version effective at a point in time. Returns null when no
 * version covers the timestamp; callers must fail closed.
 */
export const resolvePrice = internalQuery({
  args: {
    providerKey: v.string(),
    modelKey: v.string(),
    at: v.number(),
  },
  returns: v.union(
    v.null(),
    v.object({
      priceVersionId: v.id("providerPriceVersions"),
      providerKey: v.string(),
      modelKey: v.string(),
      currency: v.string(),
      inputMicrosPerMillionTokens: v.number(),
      outputMicrosPerMillionTokens: v.number(),
      cachedInputMicrosPerMillionTokens: v.optional(v.number()),
      effectiveAt: v.number(),
      expiresAt: v.optional(v.number()),
      source: v.string(),
      verifiedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const candidates = await ctx.db
      .query("providerPriceVersions")
      .withIndex("by_provider_key_and_model_key_and_effective_at", (q) =>
        q
          .eq("providerKey", args.providerKey)
          .eq("modelKey", args.modelKey)
          .lte("effectiveAt", args.at),
      )
      .order("desc")
      .take(10);
    const match = candidates.find(
      (candidate) =>
        candidate.expiresAt === undefined || candidate.expiresAt > args.at,
    );
    if (!match) return null;
    const result: {
      priceVersionId: typeof match._id;
      providerKey: string;
      modelKey: string;
      currency: string;
      inputMicrosPerMillionTokens: number;
      outputMicrosPerMillionTokens: number;
      cachedInputMicrosPerMillionTokens?: number;
      effectiveAt: number;
      expiresAt?: number;
      source: string;
      verifiedAt: number;
    } = {
      priceVersionId: match._id,
      providerKey: match.providerKey,
      modelKey: match.modelKey,
      currency: match.currency,
      inputMicrosPerMillionTokens: match.inputMicrosPerMillionTokens,
      outputMicrosPerMillionTokens: match.outputMicrosPerMillionTokens,
      effectiveAt: match.effectiveAt,
      source: match.source,
      verifiedAt: match.verifiedAt,
    };
    if (match.cachedInputMicrosPerMillionTokens !== undefined) {
      result.cachedInputMicrosPerMillionTokens =
        match.cachedInputMicrosPerMillionTokens;
    }
    if (match.expiresAt !== undefined) result.expiresAt = match.expiresAt;
    return result;
  },
});
