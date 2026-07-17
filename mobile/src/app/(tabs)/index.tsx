import { useState, useCallback, useEffect } from "react";
import { View, Text, Pressable, ScrollView, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";

interface Profile {
  full_name: string | null;
  plan: string | null;
  referral_code: string | null;
  wallet_balance: number | null;
}

interface DashData {
  profile: Profile | null;
  loading: boolean;
  error: string | null;
}

export default function DashboardScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [data, setData] = useState<DashData>({
    profile: null,
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    try {
      const { data: profile, error } = await supabase
        .from("profiles")
        .select("full_name, plan, referral_code, wallet_balance")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw error;
      setData({ profile, loading: false, error: null });
    } catch (err) {
      setData({ profile: null, loading: false, error: "Impossible de charger le tableau de bord." });
    }
  }, [user]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  }, [loadDashboard]);

  const displayName = data.profile?.full_name ?? user?.email?.split("@")[0] ?? "Toi";
  const walletBalance = ((data.profile?.wallet_balance ?? 0) / 100).toFixed(2);
  const referralCode = data.profile?.referral_code ?? "—";
  const plan = data.profile?.plan ?? "free";

  if (data.loading) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (data.error) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Text className="text-foreground text-base mb-4 text-center">{data.error}</Text>
        <Pressable
          testID="dashboard-retry"
          onPress={onRefresh}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingHorizontal: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
      testID="dashboard-scroll"
    >
      <View className="mb-8">
        <Text className="text-3xl font-semibold text-foreground mb-2">Bonjour {displayName} 👋</Text>
        <Text className="text-muted">Voici ton tableau de bord AROGYA.</Text>
      </View>

      <View className="gap-4 mb-8">
        <DashCard
          testID="dashboard-wallet-card"
          title="Wallet"
          value={`${walletBalance.replace(".", ",")} €`}
          label="Solde"
          onPress={() => router.push("/(tabs)/wallet" as any)}
        />
        <DashCard
          testID="dashboard-referral-card"
          title="Parrainage"
          value={referralCode}
          label="Mon code"
          onPress={() => router.push("/referral" as any)}
        />
        <DashCard
          testID="dashboard-plan-card"
          title="Plan"
          value={plan}
          label="Abonnement"
          onPress={() => router.push("/parametres" as any)}
        />
      </View>

      <View className="gap-4">
        <Pressable
          testID="dashboard-cercles"
          className="rounded-2xl bg-surface border border-border p-6"
          onPress={() => router.push("/(tabs)/cercles" as any)}
        >
          <Text className="text-xl font-semibold mb-2 text-foreground">Cercles d&apos;intention</Text>
          <Text className="text-muted text-sm">Rejoins un cercle ouvert ou crée le tien. Soutien collectif en direct.</Text>
        </Pressable>
        <Pressable
          testID="dashboard-oracle"
          className="rounded-2xl bg-surface border border-border p-6"
          onPress={() => router.push("/(tabs)/oracle-sommeil" as any)}
        >
          <Text className="text-xl font-semibold mb-2 text-foreground">Oracle du sommeil</Text>
          <Text className="text-muted text-sm">Toutes tes questions sur le sommeil, sans jargon, sans jugement.</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function DashCard({
  testID,
  title,
  value,
  label,
  onPress,
}: {
  testID: string;
  title: string;
  value: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} className="rounded-2xl bg-surface border border-border p-5">
      <Text className="text-xs uppercase tracking-wider text-muted mb-1">{title}</Text>
      <Text className="text-2xl font-semibold text-primary">{value}</Text>
      <Text className="text-xs text-muted mt-1">{label}</Text>
    </Pressable>
  );
}
