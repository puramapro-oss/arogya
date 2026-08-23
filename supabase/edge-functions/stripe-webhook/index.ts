// Edge function : stripe-webhook
// Routes by metadata.app: "bimba" → bimba schema; "sara" → sara schema; "arogya" → arogya schema; else → purama_origin schema.
// BIMBA events: checkout.session.completed, customer.subscription.updated/deleted
// SARA events: checkout.session.completed, customer.subscription.deleted, invoice.payment_failed
// AROGYA events: customer.subscription.created/updated/deleted, invoice.paid, invoice.payment_failed
//   (checkout.session.completed is a no-op for AROGYA — state comes from subscription_data.metadata,
//   set at checkout time, which Stripe copies onto the created Subscription object)
// PURAMA_ORIGIN events: all original logic (primes_paliers, invoice, connect)
//
// AROGYA onboarding note (2026-07-09) : ce compte Stripe live plafonne à 16
// webhook endpoints. Plutôt que de demander un 17e slot (refusé par Stripe),
// AROGYA a été ajoutée comme 4e tenant de ce routeur partagé déjà existant
// (créé pour BIMBA/SARA/PURAMA_ORIGIN). Zéro nouveau webhook Stripe créé —
// les events sont déjà tous activés sur l'endpoint existant. Toute nouvelle
// app Purama qui a besoin d'un webhook Stripe doit suivre ce même pattern au
// lieu de demander un nouveau slot. Détails complets : task_plan.md (AROGYA repo, section B2).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Stripe, stripe, sbAdmin } from "./shared.ts";
import { bimbaStatus, bimbaUpdateStatus } from "./bimba-handlers.ts";
import { saraSetPremium, saraSetFree, saraFindUserByCustomer } from "./sara-handlers.ts";
import {
  findUserByCustomer,
  markInvoicePaid,
  unlockNextPalier,
  suspendPalierOfCurrentMonth,
  reverseLastTransfer,
} from "./purama-origin-handlers.ts";
import {
  arogyaProcessOnce,
  arogyaUpsertSubscription,
  arogyaHandleSubscriptionDeleted,
  arogyaHandleInvoicePaid,
  arogyaHandleInvoiceFailed,
  readArogyaInvoiceMetadata,
} from "./arogya-handlers.ts";

const WEBHOOK_SECRET = Deno.env.get("STRIPE_WEBHOOK_SECRET") ?? "";

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("method_not_allowed", { status: 405 });
  }

  const sig = req.headers.get("stripe-signature") ?? "";
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, sig, WEBHOOK_SECRET);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.error("[stripe-webhook] signature invalid:", msg);
    return new Response(`signature_invalid: ${msg}`, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object as Stripe.Checkout.Session;

        if (s.metadata?.app === "bimba") {
          if (s.client_reference_id) {
            await bimbaUpdateStatus(s.client_reference_id, "trial");
            console.error("[stripe-webhook] bimba checkout → trial:", s.client_reference_id);
          }
          break;
        }

        if (s.metadata?.app === "sara") {
          if (s.client_reference_id && s.customer) {
            await saraSetPremium(s.client_reference_id, String(s.customer));
            console.error("[stripe-webhook] sara checkout → premium:", s.client_reference_id);
          }
          break;
        }

        if (s.metadata?.app === "arogya") break;

        if (!s.customer || !s.subscription || !s.client_reference_id) break;
        const userId = s.client_reference_id;
        const plan = (s.metadata?.plan as string) ?? "starter";
        const subId = String(s.subscription);
        await sbAdmin
          .schema("purama_origin")
          .from("stripe_subscriptions_v2")
          .upsert(
            {
              user_id: userId,
              stripe_subscription_id: subId,
              stripe_customer_id: String(s.customer),
              plan,
              status: "active",
              months_paid_count: 0,
            },
            { onConflict: "stripe_subscription_id" }
          );
        break;
      }

      case "customer.subscription.created": {
        const sub = event.data.object as Stripe.Subscription;
        if (sub.metadata?.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaUpsertSubscription(sub));
        }
        break;
      }

      case "invoice.paid": {
        const inv = event.data.object as Stripe.Invoice;

        const arogyaMetaPaid = readArogyaInvoiceMetadata(inv);
        if (arogyaMetaPaid.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaHandleInvoicePaid(inv, arogyaMetaPaid));
          break;
        }

        const subId = inv.subscription as string | null;
        if (!subId) break;
        const userId = await findUserByCustomer(String(inv.customer));
        if (!userId) break;
        const paidAt = new Date((inv.status_transitions?.paid_at ?? Date.now() / 1000) * 1000).toISOString();
        await markInvoicePaid(subId, paidAt);
        await unlockNextPalier(userId);
        break;
      }

      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        const customerId = String(inv.customer);

        const arogyaMetaFailed = readArogyaInvoiceMetadata(inv);
        if (arogyaMetaFailed.app === "arogya") {
          await arogyaProcessOnce(event, () => arogyaHandleInvoiceFailed(inv, arogyaMetaFailed));
          break;
        }

        const saraUserId = await saraFindUserByCustomer(customerId);
        if (saraUserId) {
          await saraSetFree(saraUserId);
          console.error("[stripe-webhook] sara invoice.payment_failed → free:", saraUserId);
          break;
        }

        const originUserId = await findUserByCustomer(customerId);
        if (!originUserId) break;
        await suspendPalierOfCurrentMonth(originUserId, "invoice_payment_failed");
        break;
      }

      case "charge.refunded": {
        const ch = event.data.object as Stripe.Charge;
        const userId = await findUserByCustomer(String(ch.customer));
        if (!userId) break;
        await reverseLastTransfer(userId, (ch.amount_refunded ?? 0) / 100, "charge_refunded");
        break;
      }

      case "account.updated": {
        const acc = event.data.object as Stripe.Account;
        await sbAdmin
          .schema("purama_origin")
          .from("connect_accounts")
          .update({
            onboarding_complete: acc.details_submitted ?? false,
            charges_enabled: acc.charges_enabled ?? false,
            payouts_enabled: acc.payouts_enabled ?? false,
            details_submitted: acc.details_submitted ?? false,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_account_id", acc.id);
        break;
      }

      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;

        if (sub.metadata?.app === "arogya") {
          await arogyaProcessOnce(event, () =>
            event.type === "customer.subscription.deleted"
              ? arogyaHandleSubscriptionDeleted(sub)
              : arogyaUpsertSubscription(sub)
          );
          break;
        }

        if (sub.metadata?.app === "bimba") {
          const userId = sub.metadata?.user_id;
          if (userId) {
            const status = bimbaStatus(sub.status);
            await bimbaUpdateStatus(userId, status);
            console.error("[stripe-webhook] bimba sub →", status, ":", userId);
          }
          break;
        }

        if (sub.metadata?.app === "sara") {
          const userId = sub.metadata?.user_id;
          if (userId) {
            const isCanceled = event.type === "customer.subscription.deleted" || sub.status === "canceled";
            if (isCanceled) {
              await saraSetFree(userId);
              console.error("[stripe-webhook] sara sub.deleted → free:", userId);
            }
          }
          break;
        }

        await sbAdmin
          .schema("purama_origin")
          .from("stripe_subscriptions_v2")
          .update({
            status: sub.status,
            cancel_at_period_end: sub.cancel_at_period_end ?? false,
            current_period_end: sub.current_period_end
              ? new Date(sub.current_period_end * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_subscription_id", sub.id);
        break;
      }

      default:
        break;
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    console.error(`[stripe-webhook] handler_error (${event.type}):`, msg);
    return new Response(JSON.stringify({ error: "handler_error", detail: msg }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
});
