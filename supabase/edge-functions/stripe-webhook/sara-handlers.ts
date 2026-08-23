import { sbAdmin } from "./shared.ts";

export async function saraSetPremium(userId: string, customerId: string) {
  await sbAdmin
    .schema("sara")
    .from("profiles")
    .update({ plan: "premium", subscription_status: "active", stripe_customer_id: customerId })
    .eq("id", userId);
}

export async function saraSetFree(userId: string) {
  await sbAdmin
    .schema("sara")
    .from("profiles")
    .update({ plan: "free", subscription_status: "inactive" })
    .eq("id", userId);
}

export async function saraFindUserByCustomer(customerId: string): Promise<string | null> {
  const { data } = await sbAdmin
    .schema("sara")
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .limit(1)
    .maybeSingle();
  return data?.id ?? null;
}
