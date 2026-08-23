import { sbAdmin } from "./shared.ts";

export function bimbaStatus(stripeStatus: string): "trial" | "active" | "expired" {
  if (stripeStatus === "trialing") return "trial";
  if (stripeStatus === "active") return "active";
  return "expired";
}

export async function bimbaUpdateStatus(userId: string, status: "trial" | "active" | "expired") {
  await sbAdmin
    .schema("bimba")
    .from("profiles")
    .update({ subscription_status: status })
    .eq("user_id", userId);
}
