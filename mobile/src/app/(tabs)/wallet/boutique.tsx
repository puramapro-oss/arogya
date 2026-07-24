/**
 * AROGYA mobile — Boutique (points redemption).
 * Port of src/app/(dashboard)/boutique/page.tsx.
 *
 * FEATURES:
 * - Rewards catalog (single item: +3d trial extension, 300pts).
 * - Points balance display from wallets.points_balance (RLS).
 * - Eligibility check (trial active + no subscription) via profiles.trial_ends_at + subscriptions.
 * - Redeem via apiFetch("/api/boutique/redeem") — bearer-authed, rate-limited API route.
 * - Loading/error/empty states, refresh-to-reload.
 *
 * VISUAL: Matches wallet.tsx glass cards, emerald primary accent, rounded-2xl.
 */
import { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  Pressable,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gift } from "lucide-react-native";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";

interface Reward {
  id: string;
  label: string;
  description: string;
  costPoints: number;
}

const REWARDS: Reward[] = [
  {
    id: "trial_3d",
    label: "+3 jours d'essai",
    description: "Prolonge ton essai gratuit de 3 jours (uniquement si aucun abonnement actif).",
    costPoints: 300,
  },
];

interface BoutiqueData {
  points: number;
  trialActive: boolean;
  hasSubscription: boolean;
}

interface BoutiqueState {
  data: BoutiqueData | null;
  loading: boolean;
  error: string | null;
}

export default function BoutiqueScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [state, setState] = useState<BoutiqueState>({
    data: null,
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [redeemingId, setRedeemingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: wallet }, { data: profile }, { data: subscription }] = await Promise.all([
        supabase.from("wallets").select("points_balance").eq("user_id", user.id).maybeSingle(),
        supabase.from("profiles").select("trial_ends_at").eq("id", user.id).maybeSingle(),
        supabase.from("subscriptions").select("id").eq("user_id", user.id).maybeSingle(),
      ]);

      const points = (wallet as { points_balance?: number } | null)?.points_balance ?? 0;
      const trialEndsAt = (profile as { trial_ends_at?: string | null } | null)?.trial_ends_at;
      const trialActive = !!trialEndsAt && new Date(trialEndsAt).getTime() > Date.now();
      const hasSubscription = !!subscription;

      setState({
        data: { points, trialActive, hasSubscription },
        loading: false,
        error: null,
      });
    } catch (err) {
      setState({ data: null, loading: false, error: "Impossible de charger la boutique." });
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const handleRedeem = useCallback(
    async (rewardId: string, label: string) => {
      setRedeemingId(rewardId);
      try {
        await apiFetch("/api/boutique/redeem", {
          method: "POST",
          body: { rewardId },
        });
        Alert.alert("Succès", `${label} échangée avec succès.`);
        await loadData();
      } catch (err) {
        Alert.alert("Erreur", (err as Error).message);
      } finally {
        setRedeemingId(null);
      }
    },
    [loadData]
  );

  if (state.loading) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (state.error) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Text className="text-foreground text-base mb-4 text-center">{state.error}</Text>
        <Pressable
          testID="boutique-retry"
          onPress={onRefresh}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  const { points, trialActive, hasSubscription } = state.data!;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="px-4 py-3 flex-row items-center border-b border-border">
        <Pressable onPress={() => router.back()} testID="boutique-back">
          <Text className="text-sm text-muted">← Retour</Text>
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16, paddingTop: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
        testID="boutique-scroll"
      >
        <View className="mb-6">
          <Text className="text-3xl font-semibold text-foreground mb-1">Boutique</Text>
          <Text className="text-muted text-sm">
            Échange tes points contre des récompenses. Solde actuel :{" "}
            <Text className="text-foreground font-semibold">{points.toLocaleString("fr-FR")} pts</Text>
          </Text>
        </View>

        {points === 0 && (
          <View
            testID="boutique-empty"
            className="rounded-2xl bg-surface border border-border p-6 items-center justify-center gap-3"
          >
            <View className="w-16 h-16 rounded-full bg-background items-center justify-center mb-2">
              <Gift color="rgba(245,245,250,0.6)" size={28} strokeWidth={1.5} />
            </View>
            <Text className="text-lg font-semibold text-foreground text-center">Pas encore de points</Text>
            <Text className="text-sm text-muted text-center leading-relaxed">
              Les points s&apos;accumulent via les missions, concours et achievements (à venir prochainement). Reviens
              échanger tes gains ici.
            </Text>
          </View>
        )}

        <View className="gap-4">
          {REWARDS.map((reward) => {
            const eligible = trialActive && !hasSubscription;
            const affordable = points >= reward.costPoints;
            const canRedeem = eligible && affordable;
            const isRedeeming = redeemingId === reward.id;

            return (
              <View
                key={reward.id}
                testID={`boutique-reward-${reward.id}`}
                className="rounded-2xl bg-surface border border-border p-6 gap-3"
              >
                <Text className="text-lg font-semibold text-foreground">{reward.label}</Text>
                <Text className="text-sm text-muted leading-relaxed">{reward.description}</Text>
                <Text className="text-xs uppercase tracking-wider text-muted">
                  {reward.costPoints.toLocaleString("fr-FR")} pts
                </Text>
                <Pressable
                  testID={`boutique-redeem-${reward.id}`}
                  onPress={() => handleRedeem(reward.id, reward.label)}
                  disabled={!canRedeem || isRedeeming}
                  className="h-11 rounded-full bg-primary items-center justify-center disabled:opacity-50"
                >
                  {isRedeeming ? (
                    <ActivityIndicator color="#0A0A0F" />
                  ) : (
                    <Text className="text-[#0A0A0F] font-medium">
                      {canRedeem ? "Échanger" : !affordable ? "Solde insuffisant" : "Non éligible"}
                    </Text>
                  )}
                </Pressable>
                {!eligible && (
                  <Text className="text-xs text-muted leading-relaxed">
                    {hasSubscription
                      ? "Abonnement actif — cette récompense ne s'applique pas."
                      : "Disponible uniquement pendant l&apos;essai gratuit."}
                  </Text>
                )}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
