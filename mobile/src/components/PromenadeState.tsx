/**
 * AROGYA mobile — Promenade (trial-ended, no subscription) upsell state.
 *
 * Shown when user tries to create/join a circle or chat with oracle after their
 * trial has expired without subscribing. iOS-compliant neutral messaging.
 */
import { View, Text } from "react-native";
import { Lock } from "lucide-react-native";
import { SubscribeButton } from "./SubscribeButton";

interface PromenadeStateProps {
  /** Neutral title describing what's blocked. Default: "Accès restreint" */
  title?: string;
  /** Explanation message. */
  message: string;
  /** Neutral button label. Default: "Débloquer l'accès" */
  buttonLabel?: string;
  testID?: string;
}

/**
 * Renders a centered upsell state with neutral wording (iOS-compliant).
 * NEVER mentions pricing/currency — that happens on the web pricing page.
 */
export function PromenadeState({
  title = "Accès restreint",
  message,
  buttonLabel = "Débloquer l'accès",
  testID,
}: PromenadeStateProps) {
  return (
    <View testID={testID} className="flex-1 items-center justify-center px-6">
      <View className="w-16 h-16 rounded-full bg-surface items-center justify-center mb-4">
        <Lock color="rgba(245,245,250,0.6)" size={28} strokeWidth={1.5} />
      </View>
      <Text className="text-xl font-semibold text-foreground mb-2 text-center">{title}</Text>
      <Text className="text-muted text-center mb-6">{message}</Text>
      <SubscribeButton label={buttonLabel} variant="primary" testID={`${testID}-cta`} />
    </View>
  );
}
