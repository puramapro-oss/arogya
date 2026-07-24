import { useState, useCallback, useEffect } from "react";
import { View, Text, Pressable, ScrollView, ActivityIndicator, TextInput } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LogOut } from "lucide-react-native";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { CIRCLE_CATEGORY_LABELS, type CircleCategory, type CircleStatus } from "@/lib/circles";

interface CircleData {
  id: string;
  category: CircleCategory;
  capacity: number;
  duration_per_person_min: number;
  status: CircleStatus;
  creator_id: string;
}

interface Participant {
  id: string;
  user_id: string;
  turn_order: number;
  intention: string | null;
  left_at: string | null;
  profiles: { full_name: string | null } | null;
}

interface CircleState {
  circle: CircleData | null;
  participants: Participant[];
  loading: boolean;
  error: string | null;
}

export default function CircleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [state, setState] = useState<CircleState>({
    circle: null,
    participants: [],
    loading: true,
    error: null,
  });
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [ressenti, setRessenti] = useState("");
  const [ressentiSent, setRessentiSent] = useState(false);

  const loadCircle = useCallback(async () => {
    if (!user || !id) return;
    try {
      const [{ data: circle, error: circleErr }, { data: participants, error: participantsErr }] = await Promise.all([
        supabase
          .from("circles")
          .select("id, category, capacity, duration_per_person_min, status, creator_id")
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("circle_participants")
          .select("id, user_id, turn_order, intention, left_at, profiles(full_name)")
          .eq("circle_id", id)
          .order("turn_order", { ascending: true }),
      ]);

      if (circleErr || !circle) throw circleErr ?? new Error("Cercle introuvable.");
      if (participantsErr) throw participantsErr;

      setState({
        circle: circle as unknown as CircleData,
        participants: (participants ?? []) as unknown as Participant[],
        loading: false,
        error: null,
      });
    } catch (err) {
      setState({ circle: null, participants: [], loading: false, error: (err as Error).message });
    }
  }, [user, id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCircle();
  }, [loadCircle]);

  const join = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${id}/join`, { method: "POST", body: {} });
      await loadCircle();
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const launch = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${id}/launch`, { method: "POST" });
      await loadCircle();
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${id}/leave`, { method: "POST" });
      router.back();
    } catch (err) {
      setActionError((err as Error).message);
      setBusy(false);
    }
  };

  const sendRessenti = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await apiFetch(`/api/circles/${id}/ressenti`, {
        method: "POST",
        body: { ressenti: ressenti.trim() || undefined },
      });
      setRessentiSent(true);
    } catch (err) {
      setActionError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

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

  if (state.error || !state.circle) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Text className="text-foreground text-base mb-4 text-center">
          {state.error ?? "Cercle introuvable."}
        </Text>
        <Pressable
          testID="circle-back"
          onPress={() => router.back()}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Retour</Text>
        </Pressable>
      </View>
    );
  }

  const { circle, participants } = state;
  const activeParticipants = participants.filter((p) => !p.left_at);
  const isCreator = circle.creator_id === user?.id;
  const isParticipant = activeParticipants.some((p) => p.user_id === user?.id);
  const isFull = circle.capacity !== 0 && activeParticipants.length >= circle.capacity;

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-between px-4 py-3 border-b border-border">
        <View>
          <Text className="text-xs uppercase tracking-wider text-muted">
            {CIRCLE_CATEGORY_LABELS[circle.category]}
          </Text>
          <Text className="text-sm text-muted">
            {circle.status === "live" ? "En direct" : circle.status === "closed" ? "Terminé" : "En attente"}
          </Text>
        </View>
        <Pressable
          testID="circle-leave"
          onPress={leave}
          disabled={busy}
          className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center"
        >
          <LogOut color="rgba(245,245,250,0.6)" size={18} strokeWidth={1.5} />
        </Pressable>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 16, paddingBottom: insets.bottom + 16, gap: 16 }}
      >
        <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
          <Text className="text-lg font-semibold text-foreground">
            {activeParticipants.length} participant{activeParticipants.length > 1 ? "s" : ""}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {activeParticipants.map((p) => {
              const firstName = (p.profiles?.full_name ?? "Anonyme").split(" ")[0];
              return (
                <View key={p.id} className="px-3 py-1.5 rounded-full bg-background border border-border">
                  <Text className="text-sm text-foreground">{firstName}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {circle.status === "open" && !isParticipant && (
          <Pressable
            testID="circle-join"
            onPress={join}
            disabled={busy || isFull}
            className="h-12 rounded-full bg-primary items-center justify-center disabled:opacity-50"
          >
            {busy ? (
              <ActivityIndicator color="#0A0A0F" />
            ) : (
              <Text className="text-[#0A0A0F] font-medium">{isFull ? "Complet" : "Rejoindre"}</Text>
            )}
          </Pressable>
        )}

        {circle.status === "open" && isCreator && (
          <Pressable
            testID="circle-launch"
            onPress={launch}
            disabled={busy || activeParticipants.length < 2}
            className="h-12 rounded-full bg-secondary items-center justify-center disabled:opacity-50"
          >
            {busy ? (
              <ActivityIndicator color="#0A0A0F" />
            ) : (
              <Text className="text-[#0A0A0F] font-medium">
                {activeParticipants.length < 2 ? "En attente d'un 2e participant" : "Lancer le cercle"}
              </Text>
            )}
          </Pressable>
        )}

        {circle.status === "live" && (
          <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
            <Text className="text-foreground text-center">
              Cercle en direct. Minuteur géré côté serveur — recharge pour voir les changements en temps réel.
            </Text>
          </View>
        )}

        {circle.status === "closed" && isParticipant && !ressentiSent && (
          <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
            <Text className="text-foreground font-semibold">Comment te sens-tu maintenant ?</Text>
            <TextInput
              value={ressenti}
              onChangeText={setRessenti}
              placeholder="Ton ressenti (optionnel)"
              placeholderTextColor="rgba(245,245,250,0.4)"
              multiline
              numberOfLines={3}
              maxLength={1000}
              testID="circle-ressenti-input"
              className="min-h-[80px] p-3 rounded-2xl bg-background border border-border text-foreground"
            />
            <Pressable
              testID="circle-ressenti-send"
              onPress={sendRessenti}
              disabled={busy}
              className="h-11 rounded-full bg-primary items-center justify-center disabled:opacity-50"
            >
              {busy ? (
                <ActivityIndicator color="#0A0A0F" />
              ) : (
                <Text className="text-[#0A0A0F] font-medium">Envoyer mon ressenti</Text>
              )}
            </Pressable>
          </View>
        )}

        {circle.status === "closed" && isParticipant && ressentiSent && (
          <View className="rounded-2xl bg-surface border border-border p-5">
            <Text className="text-secondary text-center">Merci pour ton partage. À bientôt dans un nouveau cercle.</Text>
          </View>
        )}

        {actionError && (
          <Text testID="circle-action-error" className="text-sm text-red-500 text-center">
            {actionError}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
