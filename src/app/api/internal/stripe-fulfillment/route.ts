/**
 * POST /api/internal/stripe-fulfillment
 *   Dispatché par karma après vérif Stripe centrale. Authentifié via
 *   INTERNAL_WEBHOOK_SECRET + défense en profondeur via x-stripe-signature.
 *   Idempotent (table stripe_events). Met à jour subscriptions + profiles +
 *   crée commission parrainage si applicable.
 *
 * En mock-mode (MOCK_STRIPE_CONNECT=true) : accepte JSON brut sans signature.
 *
 * Handlers par type d'event → ./handlers.ts (fichier séparé, cf audit
 * qa-agent P6 : route.ts dépassait 300 lignes).
 */
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServiceClient } from "@/lib/supabase-server";
import { getStripe, isStripeMocked } from "@/lib/stripe";
import {
  handleSubscriptionEvent,
  handleSubscriptionDeleted,
  handleInvoicePayment,
  handleInvoiceFailed,
  type SubscriptionEvent,
} from "./handlers";
import type Stripe from "stripe";

export const dynamic = "force-dynamic";

interface MockEvent {
  id: string;
  type: string;
  data: { object: SubscriptionEvent | Record<string, unknown> };
}

export async function POST(req: NextRequest) {
  const service = getSupabaseServiceClient();
  let event: { id: string; type: string; data: { object: unknown } };

  if (isStripeMocked()) {
    const json = await req.json().catch(() => null);
    if (!json || typeof json !== "object") {
      return NextResponse.json({ error: "JSON invalide." }, { status: 400 });
    }
    const mock = json as MockEvent;
    if (!mock.id || !mock.type) {
      return NextResponse.json({ error: "Event id/type requis." }, { status: 400 });
    }
    event = mock;
  } else {
    // 1. Vérifier secret interne (dispatcher karma)
    const internalSecret = req.headers.get("x-internal-secret");
    if (internalSecret !== process.env.INTERNAL_WEBHOOK_SECRET) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
    }

    // 2. Défense en profondeur : re-vérifier signature Stripe originale
    const sig = req.headers.get("x-stripe-signature");
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!sig || !secret) {
      return NextResponse.json(
        { error: "Signature ou secret webhook manquant." },
        { status: 400 }
      );
    }
    const raw = await req.text();
    try {
      event = getStripe().webhooks.constructEvent(raw, sig, secret);
    } catch (err) {
      return NextResponse.json(
        {
          error: "Signature invalide.",
          debug: err instanceof Error ? err.message : "unknown",
        },
        { status: 400 }
      );
    }
  }

  // Idempotence : skip si event_id déjà traité
  const { data: existing } = await service
    .from("stripe_events")
    .select("event_id")
    .eq("event_id", event.id)
    .maybeSingle();
  if (existing) {
    return NextResponse.json({ ok: true, idempotent: true });
  }

  let outcome: { ok: boolean; status: string } = { ok: true, status: "processed" };

  try {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.trial_will_end":
        await handleSubscriptionEvent(service, event.data.object as SubscriptionEvent);
        break;
      case "customer.subscription.deleted":
        await handleSubscriptionDeleted(service, event.data.object as SubscriptionEvent);
        break;
      case "invoice.payment_succeeded":
        await handleInvoicePayment(
          service,
          event.data.object as Stripe.Invoice
        );
        break;
      case "invoice.payment_failed":
        await handleInvoiceFailed(service, event.data.object as Stripe.Invoice);
        break;
      default:
        outcome = { ok: true, status: "skipped" };
    }
  } catch (error) {
    outcome = {
      ok: false,
      status: error instanceof Error ? error.message : "failed",
    };
  }

  await service.from("stripe_events").insert({
    event_id: event.id,
    event_type: event.type,
    payload: event as unknown as Record<string, unknown>,
    status: outcome.ok ? "processed" : "failed",
  });

  return NextResponse.json({ ok: outcome.ok });
}
