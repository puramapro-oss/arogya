import Stripe from "https://esm.sh/stripe@17.6.0?target=deno";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const STRIPE_SECRET = Deno.env.get("STRIPE_SECRET_KEY") ?? "";
const SB_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SB_SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export const stripe = new Stripe(STRIPE_SECRET, {
  apiVersion: "2025-01-27.acacia" as never,
  httpClient: Stripe.createFetchHttpClient(),
});

export const sbAdmin = createClient(SB_URL, SB_SERVICE, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export { Stripe };
