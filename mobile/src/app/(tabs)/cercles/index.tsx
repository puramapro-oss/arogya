import { useState, useCallback, useEffect } from "react";
import { View, Text, Pressable, FlatList, RefreshControl, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, Users } from "lucide-react-native";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { CIRCLE_CATEGORY_LABELS, capacityLabel, type CircleCategory } from "@/lib/circles";
import { CreateCircleModal } from "@/components/cercles/CreateCircleModal";

interface CircleRow {
  id: string;
  category: CircleCategory;
  capacity: number;
  status: "open" | "live";
  duration_per_person_min: number;
  circle_participants: { count: number }[];
}

interface CerclesState {
  circles: CircleRow[];
  loading: boolean;
  error: string | null;
}

export default function CerclesScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [state, setState] = useState<CerclesState>({
    circles: [],
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);

  const loadCircles = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from("circles")
        .select("id, category, capacity, status, duration_per_person_min, circle_participants(count)")
        .in("status", ["open", "live"])
        .order("created_at", { ascending: false })
        .limit(60);

      if (error) throw error;
      setState({ circles: (data as unknown as CircleRow[]) ?? [], loading: false, error: null });
    } catch (err) {
      setState({ circles: [], loading: false, error: "Impossible de charger les cercles." });
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCircles();
  }, [loadCircles]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadCircles();
    setRefreshing(false);
  }, [loadCircles]);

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
          testID="cercles-retry"
          onPress={onRefresh}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top }}
    >
      <View className="px-4 py-4 gap-3">
        <Text className="text-3xl font-semibold text-foreground">Cercles d&apos;intention</Text>
        <Text className="text-muted text-sm">
          Rejoins un cercle ouvert ou crée le tien. Expérience spirituelle collective, volontaire et anonyme.
        </Text>
        <Pressable
          testID="create-circle-open"
          onPress={() => setCreateModalVisible(true)}
          className="h-11 rounded-full bg-primary items-center justify-center flex-row gap-2"
        >
          <Plus color="#0A0A0F" size={18} strokeWidth={1.5} />
          <Text className="text-[#0A0A0F] font-medium">Créer un cercle</Text>
        </Pressable>
      </View>

      <FlatList
        data={state.circles}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 16, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
        testID="cercles-list"
        renderItem={({ item }) => {
          const participantCount = item.circle_participants?.[0]?.count ?? 0;
          const isFull = item.capacity !== 0 && participantCount >= item.capacity;
          const statusLabel = item.status === "live" ? "En direct" : "Ouvert";
          const statusColor = item.status === "live" ? "#10B981" : "#06B6D4";

          return (
            <Pressable
              testID={`circle-card-${item.id}`}
              onPress={() => router.push(`/(tabs)/cercles/${item.id}` as never)}
              className="rounded-2xl bg-surface border border-border p-5 gap-3"
            >
              <View className="flex-row items-center justify-between">
                <Text className="font-semibold text-foreground">{CIRCLE_CATEGORY_LABELS[item.category]}</Text>
                <View className="px-2 py-1 rounded-full" style={{ backgroundColor: `${statusColor}20` }}>
                  <Text className="text-xs font-medium" style={{ color: statusColor }}>
                    {statusLabel}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-2">
                <Users color="rgba(245,245,250,0.6)" size={16} strokeWidth={1.5} />
                <Text className="text-sm text-muted">
                  {participantCount}/{capacityLabel(item.capacity)} · {item.duration_per_person_min} min/pers.
                </Text>
              </View>
              <View className="h-9 rounded-full border border-border items-center justify-center">
                <Text className="text-foreground font-medium text-sm">
                  {item.status === "live" ? "Déjà en cours" : isFull ? "Complet" : "Rejoindre"}
                </Text>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View className="items-center justify-center py-16 px-6">
            <Text className="text-foreground text-lg mb-2">Aucun cercle ouvert pour l&apos;instant</Text>
            <Text className="text-muted text-center">Sois le premier à en créer un — quelqu&apos;un te rejoindra.</Text>
          </View>
        }
      />

      <CreateCircleModal
        visible={createModalVisible}
        onClose={() => setCreateModalVisible(false)}
        onCreated={(id) => {
          setCreateModalVisible(false);
          router.push(`/(tabs)/cercles/${id}` as never);
        }}
      />
    </View>
  );
}
