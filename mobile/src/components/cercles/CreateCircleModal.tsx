import { useState } from "react";
import { View, Text, Pressable, ScrollView, Modal, ActivityIndicator } from "react-native";
import { X } from "lucide-react-native";
import { apiFetch, APIError } from "@/lib/api";
import {
  CIRCLE_CATEGORIES,
  CIRCLE_CATEGORY_LABELS,
  CIRCLE_CAPACITIES,
  CIRCLE_DURATIONS_MIN,
  capacityLabel,
  type CircleCategory,
} from "@/lib/circles";
import { PromenadeState } from "@/components/PromenadeState";

interface CreateCircleModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (circleId: string) => void;
}

export function CreateCircleModal({ visible, onClose, onCreated }: CreateCircleModalProps) {
  const [category, setCategory] = useState<CircleCategory>("apaisement");
  const [capacity, setCapacity] = useState<number>(10);
  const [duration, setDuration] = useState<number>(5);
  const [autoLaunch, setAutoLaunch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promenade, setPromenade] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setPromenade(false);
    try {
      const { id } = await apiFetch<{ id: string }>("/api/circles/create", {
        method: "POST",
        body: {
          category,
          capacity,
          durationPerPersonMin: duration,
          rotationMode: "auto",
          autoLaunch: capacity === 0 ? false : autoLaunch,
        },
      });
      onCreated(id);
      onClose();
    } catch (err) {
      if (err instanceof APIError && err.code === "promenade") {
        setPromenade(true);
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/70 justify-end">
        <View className="bg-background-soft rounded-t-3xl px-6 pt-6 pb-8 max-h-[90%]">
          <View className="flex-row items-center justify-between mb-6">
            <Text className="text-xl font-semibold text-foreground">Nouveau cercle</Text>
            <Pressable onPress={onClose} testID="create-circle-close">
              <X color="rgba(245,245,250,0.6)" size={24} />
            </Pressable>
          </View>

          {promenade ? (
            <PromenadeState
              testID="create-circle-promenade"
              message="Ton essai gratuit est terminé. Pour créer des cercles d'intention, active ton accès complet."
              buttonLabel="Activer mon accès"
            />
          ) : (
            <>

          <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
            <View className="gap-6">
              <View>
                <Text className="text-xs uppercase tracking-wider text-muted mb-2">Catégorie</Text>
                <View className="flex-row flex-wrap gap-2">
                  {CIRCLE_CATEGORIES.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setCategory(c)}
                      testID={`circle-category-${c}`}
                      className={`px-3 py-2 rounded-full border ${
                        category === c
                          ? "bg-primary border-primary"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text className={category === c ? "text-[#0A0A0F]" : "text-muted"}>
                        {CIRCLE_CATEGORY_LABELS[c]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="text-xs uppercase tracking-wider text-muted mb-2">Taille du groupe</Text>
                <View className="flex-row flex-wrap gap-2">
                  {CIRCLE_CAPACITIES.map((cap) => (
                    <Pressable
                      key={cap}
                      onPress={() => setCapacity(cap)}
                      testID={`circle-capacity-${cap}`}
                      className={`px-3 py-2 rounded-full border ${
                        capacity === cap
                          ? "bg-secondary border-secondary"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text className={capacity === cap ? "text-[#0A0A0F]" : "text-muted"}>
                        {capacityLabel(cap)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              <View>
                <Text className="text-xs uppercase tracking-wider text-muted mb-2">Durée par personne</Text>
                <View className="flex-row flex-wrap gap-2">
                  {CIRCLE_DURATIONS_MIN.map((d) => (
                    <Pressable
                      key={d}
                      onPress={() => setDuration(d)}
                      testID={`circle-duration-${d}`}
                      className={`px-3 py-2 rounded-full border ${
                        duration === d
                          ? "bg-secondary border-secondary"
                          : "bg-surface border-border"
                      }`}
                    >
                      <Text className={duration === d ? "text-[#0A0A0F]" : "text-muted"}>
                        {d} min
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {capacity !== 0 && (
                <Pressable
                  onPress={() => setAutoLaunch(!autoLaunch)}
                  className="flex-row items-center gap-2"
                >
                  <View
                    className={`w-5 h-5 rounded border ${
                      autoLaunch ? "bg-primary border-primary" : "bg-surface border-border"
                    } items-center justify-center`}
                  >
                    {autoLaunch && <Text className="text-[#0A0A0F] text-xs">✓</Text>}
                  </View>
                  <Text className="text-sm text-foreground flex-1">
                    Lancer automatiquement quand le groupe est complet
                  </Text>
                </Pressable>
              )}

              {capacity === 0 && (
                <Text className="text-xs text-muted">
                  Groupe illimité : tu lanceras la session manuellement quand tu seras prêt.
                </Text>
              )}

              {error && (
                <Text testID="create-circle-error" className="text-sm text-red-500">
                  {error}
                </Text>
              )}
            </View>
          </ScrollView>

          <View className="flex-row gap-3 mt-6">
            <Pressable
              onPress={submit}
              disabled={busy}
              testID="create-circle-submit"
              className="flex-1 h-12 rounded-full bg-primary items-center justify-center disabled:opacity-50"
            >
              {busy ? (
                <ActivityIndicator color="#0A0A0F" />
              ) : (
                <Text className="text-[#0A0A0F] font-medium">Créer le cercle</Text>
              )}
            </Pressable>
            <Pressable
              onPress={onClose}
              disabled={busy}
              className="h-12 px-5 rounded-full bg-background border border-border items-center justify-center"
            >
              <Text className="text-foreground font-medium">Annuler</Text>
            </Pressable>
          </View>
          </>
          )}
        </View>
      </View>
    </Modal>
  );
}
