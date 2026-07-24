/**
 * AROGYA mobile — Paramètres (Settings) tab.
 * Mirrors src/app/(dashboard)/parametres/page.tsx faithfully.
 *
 * FEATURES:
 * - Profile summary (email, plan status, trial days left if applicable).
 * - RGPD export (JSON via apiFetch, open in browser via expo-web-browser).
 * - Subscription section (iOS-compliant: read-only status + neutral "Gérer"
 *   button that opens Stripe portal via expo-web-browser, no pricing/CTA — per
 *   Apple guideline 3.1.1 since app doesn't use Apple IAP).
 * - Account deletion (exact confirmation flow from web: type "DELETE_MY_ACCOUNT",
 *   30-day grace, cancellable).
 * - Sign out (useAuthStore.signOut()).
 *
 * VISUAL STYLE: Matches existing tabs (bg-surface glass cards, rounded-2xl,
 * primary emerald accent, danger red for delete only, safe-area handling).
 */
import { useState, useCallback, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import * as WebBrowser from "expo-web-browser";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";

interface ProfileData {
  full_name: string | null;
  plan: string | null;
  trial_ends_at: string | null;
}

interface SubscriptionData {
  plan: "monthly" | "annual";
  status: string;
  trial_end: string | null;
  current_period_end: string;
  cancel_at_period_end: boolean;
}

interface DeletionRequest {
  scheduled_for: string;
  requested_at: string;
  status: string;
}

type Screen = "main" | "delete-confirm" | "delete-scheduled";

export default function ParametresScreen() {
  const { user, signOut } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionData | null>(null);
  const [deletionRequest, setDeletionRequest] = useState<DeletionRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [screen, setScreen] = useState<Screen>("main");

  // Delete confirmation state
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);

  // Busy states
  const [exportBusy, setExportBusy] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [cancelDeletionBusy, setCancelDeletionBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: prof }, { data: sub }, { data: del }] = await Promise.all([
        supabase.from("profiles").select("full_name, plan, trial_ends_at").eq("id", user.id).maybeSingle(),
        supabase
          .from("subscriptions")
          .select("plan, status, trial_end, current_period_end, cancel_at_period_end")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("account_deletion_requests")
          .select("scheduled_for, requested_at, status")
          .eq("user_id", user.id)
          .eq("status", "scheduled")
          .maybeSingle(),
      ]);

      setProfile((prof as ProfileData) ?? null);
      setSubscription((sub as SubscriptionData) ?? null);
      setDeletionRequest((del as DeletionRequest) ?? null);

      if (del?.status === "scheduled") {
        setScreen("delete-scheduled");
      }

      setLoading(false);
      setError(null);
    } catch (err) {
      setError("Impossible de charger les paramètres.");
      setLoading(false);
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

  const handleExport = useCallback(async () => {
    setExportBusy(true);
    try {
      const data = await apiFetch<{ generated_at: string; data: unknown }>("/api/rgpd/export");
      const blob = JSON.stringify(data, null, 2);
      const dataUrl = `data:application/json;charset=utf-8,${encodeURIComponent(blob)}`;
      await WebBrowser.openBrowserAsync(dataUrl, { dismissButtonStyle: "done", toolbarColor: "#0A0A0F" });
    } catch (err) {
      Alert.alert("Erreur", err instanceof Error ? err.message : "Export impossible.");
    } finally {
      setExportBusy(false);
    }
  }, []);

  const handleOpenPortal = useCallback(async () => {
    setPortalBusy(true);
    try {
      const res = await apiFetch<{ url: string }>("/api/stripe/portal", { method: "POST" });
      await WebBrowser.openBrowserAsync(res.url, {
        dismissButtonStyle: "done",
        toolbarColor: "#0A0A0F",
      });
      // Refresh after portal in case subscription changed
      await loadData();
    } catch (err) {
      Alert.alert("Erreur", err instanceof Error ? err.message : "Portail indisponible.");
    } finally {
      setPortalBusy(false);
    }
  }, [loadData]);

  const handleDeleteSubmit = useCallback(async () => {
    if (deletePhrase.toUpperCase() !== "DELETE_MY_ACCOUNT") {
      Alert.alert("Confirmation invalide", "Tape exactement « DELETE_MY_ACCOUNT » pour confirmer.");
      return;
    }
    setDeleteSubmitting(true);
    try {
      await apiFetch("/api/account/delete", {
        method: "POST",
        body: {
          confirm: "DELETE_MY_ACCOUNT",
          reason: deleteReason.trim() || undefined,
        },
      });
      await loadData(); // Will set screen to "delete-scheduled"
    } catch (err) {
      Alert.alert("Erreur", err instanceof Error ? err.message : "Action impossible.");
    } finally {
      setDeleteSubmitting(false);
    }
  }, [deletePhrase, deleteReason, loadData]);

  const handleCancelDeletion = useCallback(async () => {
    Alert.alert("Annuler la suppression ?", "Ta suppression programmée sera annulée.", [
      { text: "Non, garder la suppression", style: "cancel" },
      {
        text: "Oui, annuler",
        onPress: async () => {
          setCancelDeletionBusy(true);
          try {
            await apiFetch("/api/account/delete", { method: "DELETE" });
            await loadData();
            setScreen("main");
          } catch (err) {
            Alert.alert("Erreur", err instanceof Error ? err.message : "Annulation impossible.");
          } finally {
            setCancelDeletionBusy(false);
          }
        },
      },
    ]);
  }, [loadData]);

  const handleSignOut = useCallback(async () => {
    setSignOutBusy(true);
    try {
      await signOut();
      // AuthStore's signOut already handles redirect via expo-router&apos;s Redirect guard
    } catch (err) {
      Alert.alert("Erreur", err instanceof Error ? err.message : "Déconnexion impossible.");
      setSignOutBusy(false);
    }
  }, [signOut]);

  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : "—";

  const planStatus = getPlanStatus(profile, subscription);

  if (loading) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  if (error) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Text className="text-foreground text-base mb-4 text-center">{error}</Text>
        <Pressable
          testID="parametres-retry"
          onPress={onRefresh}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  if (screen === "delete-scheduled" && deletionRequest) {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, gap: 16 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
          testID="parametres-delete-scheduled-scroll"
        >
          <Pressable onPress={() => setScreen("main")} testID="parametres-back">
            <Text className="text-sm text-muted">← Retour</Text>
          </Pressable>

          <View className="rounded-2xl border border-red-500/40 bg-red-500/5 p-5 gap-3">
            <Text className="text-xl font-semibold text-red-500">Suppression programmée</Text>
            <Text className="text-sm text-foreground leading-relaxed">
              Tu as demandé la suppression le{" "}
              {new Date(deletionRequest.requested_at).toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
              . Effective le{" "}
              <Text className="font-semibold">
                {new Date(deletionRequest.scheduled_for).toLocaleDateString("fr-FR", {
                  day: "2-digit",
                  month: "long",
                  year: "numeric",
                })}
              </Text>
              .
            </Text>
            <Pressable
              testID="cancel-deletion"
              onPress={handleCancelDeletion}
              disabled={cancelDeletionBusy}
              className="h-12 rounded-full bg-primary items-center justify-center mt-2"
            >
              {cancelDeletionBusy ? (
                <ActivityIndicator color="#0A0A0F" />
              ) : (
                <Text className="text-[#0A0A0F] font-semibold">Annuler la suppression</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (screen === "delete-confirm") {
    return (
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1 bg-background"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ padding: 16, gap: 16 }}
          keyboardShouldPersistTaps="handled"
          testID="parametres-delete-confirm-scroll"
        >
          <Pressable onPress={() => setScreen("main")} testID="parametres-back">
            <Text className="text-sm text-muted">← Retour</Text>
          </Pressable>

          <View className="gap-2">
            <Text className="text-xs uppercase tracking-widest text-red-500">Action sensible</Text>
            <Text className="text-3xl font-semibold text-foreground">Supprimer mon compte</Text>
            <Text className="text-muted leading-relaxed">
              RGPD article 17 — droit à l&apos;effacement. Suppression effective dans 30 jours, période pendant
              laquelle tu peux annuler.
            </Text>
          </View>

          <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
            <Text className="text-lg font-semibold text-foreground">Ce qui va être supprimé</Text>
            <Text className="text-sm text-muted leading-relaxed">
              • Ton profil, tes consentements, tes préférences.{"\n"}• Tes conversations avec l&apos;IA, ton
              historique d&apos;usage.{"\n"}• Tes invitations, tes commissions de parrainage.{"\n"}• Tes tokens
              push, tes notifications.
            </Text>
            <View className="pt-2 border-t border-border">
              <Text className="text-sm text-foreground">
                <Text className="font-semibold">Ce qui est conservé :</Text> les factures (obligation comptable 10
                ans, anonymisées).
              </Text>
            </View>
          </View>

          <View className="rounded-2xl bg-surface border border-border p-5 gap-4">
            <Text className="text-sm text-foreground">
              Tu vas demander la suppression de <Text className="font-semibold">{user?.email}</Text>. La suppression
              effective aura lieu dans 30 jours, période pendant laquelle tu peux annuler à tout moment.
            </Text>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">Pourquoi pars-tu ? (facultatif, anonyme)</Text>
              <TextInput
                testID="delete-reason-input"
                value={deleteReason}
                onChangeText={setDeleteReason}
                placeholder="Quelques mots libres — ça nous aide à mieux faire."
                placeholderTextColor="rgba(245,245,250,0.4)"
                maxLength={500}
                multiline
                numberOfLines={3}
                className="rounded-2xl border border-border bg-background-soft px-4 py-3 text-sm text-foreground"
              />
            </View>

            <View className="gap-2">
              <Text className="text-sm font-medium text-foreground">
                Pour confirmer, tape <Text className="font-mono">DELETE_MY_ACCOUNT</Text>
              </Text>
              <TextInput
                testID="delete-confirm-input"
                value={deletePhrase}
                onChangeText={(text) => setDeletePhrase(text.toUpperCase())}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                className="rounded-2xl border border-red-500 bg-background-soft px-4 py-3 text-sm text-foreground font-mono"
              />
            </View>

            <Pressable
              testID="delete-submit"
              onPress={handleDeleteSubmit}
              disabled={deletePhrase.toUpperCase() !== "DELETE_MY_ACCOUNT" || deleteSubmitting}
              className="h-12 rounded-full bg-red-500 items-center justify-center disabled:opacity-40"
            >
              {deleteSubmitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text className="text-white font-semibold">Programmer la suppression dans 30 jours</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // Main screen
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16, paddingHorizontal: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
      testID="parametres-scroll"
    >
      <View className="gap-6">
        <View>
          <Text className="text-3xl font-semibold text-foreground mb-2">Paramètres</Text>
          <Text className="text-muted">
            Connecté en tant que <Text className="text-foreground font-medium">{user?.email}</Text>.
          </Text>
        </View>

        {/* Profile summary card */}
        <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
          <Text className="text-xs uppercase tracking-wider text-muted">Profil</Text>
          <View className="gap-1">
            <Text className="text-base text-foreground">
              <Text className="text-muted text-sm">Membre depuis : </Text>
              {memberSince}
            </Text>
            <Text className="text-base text-foreground">
              <Text className="text-muted text-sm">Statut : </Text>
              {planStatus}
            </Text>
          </View>
        </View>

        {/* Subscription section (iOS-compliant) */}
        {subscription && (
          <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
            <Text className="text-xs uppercase tracking-wider text-muted">Abonnement</Text>
            <View className="gap-2">
              <Text className="text-lg font-semibold text-foreground">
                AROGYA {subscription.plan === "monthly" ? "Mensuel" : "Annuel"}
              </Text>
              <Text className="text-sm text-muted">
                {subscription.cancel_at_period_end
                  ? `Se termine le ${new Date(subscription.current_period_end).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}`
                  : `Prochain prélèvement : ${new Date(subscription.current_period_end).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}`}
              </Text>
            </View>
            <Pressable
              testID="manage-subscription"
              onPress={handleOpenPortal}
              disabled={portalBusy}
              className="h-12 rounded-full border border-border items-center justify-center"
            >
              {portalBusy ? (
                <ActivityIndicator color="#10B981" />
              ) : (
                <Text className="text-primary font-medium">Gérer mon abonnement</Text>
              )}
            </Pressable>
          </View>
        )}

        {/* Aide link */}
        <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
          <Text className="text-xl font-semibold text-foreground">Besoin d&apos;aide ?</Text>
          <Pressable
            testID="parametres-aide-link"
            onPress={() => router.push("/(tabs)/parametres/aide")}
          >
            <Text className="text-sm text-primary underline">Voir la FAQ et le support →</Text>
          </Pressable>
        </View>

        {/* RGPD section */}
        <View className="rounded-2xl bg-surface border border-border p-5 gap-4">
          <Text className="text-xl font-semibold text-foreground">Tes droits RGPD</Text>
          <Text className="text-sm text-muted leading-relaxed">
            Tu peux à tout moment exporter une copie complète de tes données ou les supprimer définitivement.
            Suppression effective sous 30 jours, audit conservé en immuable.
          </Text>
          <View className="gap-3">
            <Pressable testID="rgpd-export" onPress={handleExport} disabled={exportBusy}>
              <Text className="text-sm font-medium text-primary underline">
                {exportBusy ? "Export en cours…" : "Demander l&apos;export complet de mes données (JSON)"}
              </Text>
            </Pressable>
            <Pressable testID="rgpd-delete-link" onPress={() => setScreen("delete-confirm")}>
              <Text className="text-sm text-red-500 underline">Supprimer mon compte et toutes mes données</Text>
            </Pressable>
          </View>
        </View>

        {/* Sign out */}
        <View className="rounded-2xl bg-surface border border-border p-5 gap-3">
          <Text className="text-xl font-semibold text-foreground">Session</Text>
          <Pressable
            testID="signout-button"
            onPress={handleSignOut}
            disabled={signOutBusy}
            className="h-12 rounded-full border border-border items-center justify-center"
          >
            {signOutBusy ? (
              <ActivityIndicator color="#10B981" />
            ) : (
              <Text className="text-foreground font-medium">Se déconnecter</Text>
            )}
          </Pressable>
        </View>

        <Text className="text-xs text-muted leading-relaxed text-center">
          AROGYA ne remplace pas un avis médical professionnel. En cas de détresse, appelle le 3114 (souffrance
          psychique) ou le 15 (SAMU).
        </Text>
      </View>
    </ScrollView>
  );
}

function getPlanStatus(profile: ProfileData | null, subscription: SubscriptionData | null): string {
  if (subscription) {
    if (subscription.status === "active") return "Actif";
    if (subscription.status === "trialing") {
      const daysLeft = subscription.trial_end ? daysUntil(subscription.trial_end) : null;
      return daysLeft !== null ? `Essai — ${daysLeft} jour${daysLeft > 1 ? "s" : ""} restant${daysLeft > 1 ? "s" : ""}` : "Essai";
    }
    if (subscription.cancel_at_period_end) return "Annulation programmée";
    if (subscription.status === "past_due") return "Paiement en attente";
    return "Terminé";
  }

  if (profile?.trial_ends_at) {
    const ms = new Date(profile.trial_ends_at).getTime() - Date.now();
    if (ms > 0) {
      const daysLeft = Math.ceil(ms / (24 * 3600 * 1000));
      return `Essai — ${daysLeft} jour${daysLeft > 1 ? "s" : ""} restant${daysLeft > 1 ? "s" : ""}`;
    }
    return "Essai terminé";
  }

  return "Aucun abonnement";
}

function daysUntil(isoDate: string): number {
  const ms = new Date(isoDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)));
}
