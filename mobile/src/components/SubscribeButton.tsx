/**
 * AROGYA mobile — iOS-safe subscribe CTA.
 *
 * CRITICAL: Per Apple guideline 3.1.1, button text MUST be NEUTRAL (NO pricing,
 * NO "S'abonner"/"Upgrade"). "Continuer", "Débloquer l'accès", "Activer" are safe.
 * The actual pricing/checkout happens on the web page opened in Safari.
 */
import { Pressable, Text, ActivityIndicator } from "react-native";
import { useState } from "react";
import { openSubscribeFlow } from "@/lib/subscribe";
import { useAuthStore } from "@/store/auth-store";

interface SubscribeButtonProps {
  /**
   * Neutral button text (iOS-compliant). Default: "Continuer".
   * NEVER use "S'abonner", "Upgrade", "Premium", or any price.
   */
  label?: string;
  variant?: "primary" | "secondary";
  testID?: string;
}

export function SubscribeButton({ label = "Continuer", variant = "primary", testID }: SubscribeButtonProps) {
  const user = useAuthStore((s) => s.user);
  const [busy, setBusy] = useState(false);

  async function handlePress() {
    setBusy(true);
    try {
      await openSubscribeFlow(user?.id);
    } finally {
      setBusy(false);
    }
  }

  const baseClass = "h-11 px-5 rounded-full items-center justify-center";
  const variantClass =
    variant === "primary"
      ? "bg-primary"
      : "bg-surface border border-border";
  const textClass = variant === "primary" ? "text-[#0A0A0F]" : "text-foreground";

  return (
    <Pressable
      testID={testID ?? "subscribe-button"}
      onPress={handlePress}
      disabled={busy}
      className={`${baseClass} ${variantClass}`}
    >
      {busy ? (
        <ActivityIndicator size="small" color={variant === "primary" ? "#0A0A0F" : "#10B981"} />
      ) : (
        <Text className={`${textClass} font-medium`}>{label}</Text>
      )}
    </Pressable>
  );
}
