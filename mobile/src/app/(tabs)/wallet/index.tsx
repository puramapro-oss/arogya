import { useState, useCallback, useEffect } from "react";
import { View, Text, TextInput, Pressable, ScrollView, RefreshControl, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { apiFetch } from "@/lib/api";
import { isValidIban } from "@/lib/iban";

const WALLET_MIN_WITHDRAW_CENTS = 500;

interface WalletData {
  points: number;
  cashCents: number;
  totalEarnedCents: number;
  availableCents: number;
  transactions: Array<{
    id: string;
    type: string;
    amount: number;
    currency: string;
    reason: string | null;
    created_at: string;
  }>;
}

interface WalletState {
  data: WalletData | null;
  loading: boolean;
  error: string | null;
}

export default function WalletScreen() {
  const user = useAuthStore((s) => s.user);
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [state, setState] = useState<WalletState>({
    data: null,
    loading: true,
    error: null,
  });
  const [refreshing, setRefreshing] = useState(false);

  // Withdraw form state
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [amount, setAmount] = useState("");
  const [iban, setIban] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [withdrawLoading, setWithdrawLoading] = useState(false);
  const [withdrawSuccess, setWithdrawSuccess] = useState(false);

  const loadWallet = useCallback(async () => {
    if (!user) return;
    try {
      const [
        { data: wallet, error: walletErr },
        { data: txs, error: txsErr },
        { data: availableRaw, error: availableErr },
      ] = await Promise.all([
        supabase
          .from("wallets")
          .select("points_balance, cash_balance_cents, total_earned_cents")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase
          .from("wallet_transactions")
          .select("id, type, amount, currency, reason, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase.rpc("wallet_available_cash_cents", { p_user_id: user.id }),
      ]);

      if (walletErr || txsErr || availableErr) throw walletErr ?? txsErr ?? availableErr;

      const points = (wallet as { points_balance?: number } | null)?.points_balance ?? 0;
      const cashCents = (wallet as { cash_balance_cents?: number } | null)?.cash_balance_cents ?? 0;
      const totalEarnedCents = (wallet as { total_earned_cents?: number } | null)?.total_earned_cents ?? 0;
      const availableCents = (availableRaw ?? 0) as number;
      const transactions = (txs ?? []) as WalletData["transactions"];

      setState({
        data: { points, cashCents, totalEarnedCents, availableCents, transactions },
        loading: false,
        error: null,
      });
    } catch (err) {
      setState({ data: null, loading: false, error: "Impossible de charger le wallet." });
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadWallet();
  }, [loadWallet]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadWallet();
    setRefreshing(false);
  }, [loadWallet]);

  const handleWithdrawSubmit = async () => {
    setFormError(null);
    const amountCents = Math.round(parseFloat(amount.replace(",", ".")) * 100);
    if (!Number.isFinite(amountCents) || amountCents < WALLET_MIN_WITHDRAW_CENTS) {
      setFormError(`Montant minimum : ${(WALLET_MIN_WITHDRAW_CENTS / 100).toFixed(2)} €.`);
      return;
    }
    if (!state.data || amountCents > state.data.availableCents) {
      setFormError("Ce montant dépasse ton solde disponible.");
      return;
    }
    const ibanTrimmed = iban.trim();
    if (!ibanTrimmed || !isValidIban(ibanTrimmed)) {
      setFormError("IBAN invalide.");
      return;
    }

    setWithdrawLoading(true);
    try {
      await apiFetch("/api/wallet/withdraw", {
        method: "POST",
        body: { amountCents, iban: ibanTrimmed },
      });
      setWithdrawSuccess(true);
      setAmount("");
      setIban("");
      // Reload wallet to reflect the debit
      await loadWallet();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setWithdrawLoading(false);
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

  if (state.error) {
    return (
      <View
        className="flex-1 bg-background items-center justify-center px-6"
        style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
      >
        <Text className="text-foreground text-base mb-4 text-center">{state.error}</Text>
        <Pressable
          testID="wallet-retry"
          onPress={onRefresh}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  const { points, cashCents, totalEarnedCents, availableCents, transactions } = state.data!;
  const lockedCents = Math.max(0, cashCents - availableCents);
  const canWithdraw = availableCents >= WALLET_MIN_WITHDRAW_CENTS;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top }}
    >
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 16, paddingHorizontal: 16, paddingTop: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10B981" />}
        testID="wallet-scroll"
        keyboardShouldPersistTaps="handled"
      >
        <View className="mb-6">
          <Text className="text-3xl font-semibold text-foreground mb-1">Wallet</Text>
          <Text className="text-muted text-sm">Solde, historique, retrait IBAN dès 5 €.</Text>
        </View>

        <View className="gap-4 mb-6">
          <View testID="wallet-cash-card" className="rounded-2xl bg-surface border border-border p-6 gap-3">
            <View>
              <Text className="text-xs uppercase tracking-wider text-muted mb-1">Cash</Text>
              <Text className="text-3xl font-semibold text-primary">
                {(cashCents / 100).toFixed(2).replace(".", ",")} €
              </Text>
              <Text className="text-xs text-muted mt-2">
                Total gagné : {(totalEarnedCents / 100).toFixed(2).replace(".", ",")} €
              </Text>
              {lockedCents > 0 && (
                <Text className="text-xs text-muted mt-1">
                  Dont {(lockedCents / 100).toFixed(2).replace(".", ",")} € verrouillés 30 jours (délai de rétractation).
                </Text>
              )}
            </View>

            {withdrawSuccess ? (
              <View testID="wallet-withdraw-success" className="p-4 rounded-2xl bg-secondary/10 border border-secondary">
                <Text className="text-sm text-secondary">Demande de retrait envoyée. Traitement sous quelques jours ouvrés.</Text>
              </View>
            ) : showWithdrawForm ? (
              <View testID="wallet-withdraw-form" className="p-4 rounded-2xl bg-background-soft border border-border gap-3">
                <Text className="text-xs text-muted">Disponible : {(availableCents / 100).toFixed(2).replace(".", ",")} €</Text>
                <View className="gap-1.5">
                  <Text className="text-sm text-foreground">Montant (€)</Text>
                  <TextInput
                    testID="wallet-withdraw-amount"
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    placeholder="5.00"
                    placeholderTextColor="rgba(245,245,250,0.4)"
                    className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
                  />
                </View>
                <View className="gap-1.5">
                  <Text className="text-sm text-foreground">IBAN</Text>
                  <TextInput
                    testID="wallet-withdraw-iban"
                    value={iban}
                    onChangeText={setIban}
                    autoCapitalize="characters"
                    placeholder="FR76 XXXX XXXX XXXX XXXX XXXX XXX"
                    placeholderTextColor="rgba(245,245,250,0.4)"
                    className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
                  />
                </View>
                {formError && (
                  <Text testID="wallet-withdraw-error" className="text-xs text-red-500">
                    {formError}
                  </Text>
                )}
                <View className="flex-row gap-2">
                  <Pressable
                    testID="wallet-withdraw-submit"
                    onPress={handleWithdrawSubmit}
                    disabled={withdrawLoading}
                    className="flex-1 h-11 rounded-full bg-primary items-center justify-center disabled:opacity-60"
                  >
                    {withdrawLoading ? (
                      <ActivityIndicator color="#0A0A0F" />
                    ) : (
                      <Text className="text-[#0A0A0F] font-medium">Confirmer</Text>
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setShowWithdrawForm(false);
                      setFormError(null);
                      setAmount("");
                      setIban("");
                    }}
                    className="h-11 px-4 rounded-full bg-background border border-border items-center justify-center"
                  >
                    <Text className="text-foreground font-medium">Annuler</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                testID="wallet-withdraw-open"
                onPress={() => setShowWithdrawForm(true)}
                disabled={!canWithdraw}
                className="h-11 rounded-full border border-border items-center justify-center disabled:opacity-50"
              >
                <Text className="text-foreground font-medium">
                  {canWithdraw ? "Retirer" : `Minimum ${(WALLET_MIN_WITHDRAW_CENTS / 100).toFixed(2)} € dispo`}
                </Text>
              </Pressable>
            )}
          </View>

          <View testID="wallet-points-card" className="rounded-2xl bg-surface border border-border p-6">
            <Text className="text-xs uppercase tracking-wider text-muted mb-1">Points</Text>
            <Text className="text-3xl font-semibold text-primary">{points.toLocaleString("fr-FR")}</Text>
            <Text className="text-xs text-muted mt-2">Échange tes points contre des récompenses.</Text>
            <Pressable
              onPress={() => router.push("/(tabs)/wallet/boutique")}
              className="mt-3"
              testID="wallet-boutique-link"
            >
              <Text className="text-xs text-primary underline">Voir la boutique →</Text>
            </Pressable>
          </View>
        </View>

        <View testID="wallet-history" className="rounded-2xl bg-surface border border-border p-6">
          <View className="flex-row items-center justify-between mb-4">
            <Text className="text-xl font-semibold text-foreground">Historique</Text>
            <Pressable onPress={() => router.push("/referral" as never)}>
              <Text className="text-xs text-primary underline">Gagner plus →</Text>
            </Pressable>
          </View>
          {transactions.length === 0 ? (
            <Text className="text-sm text-muted">
              Aucune transaction pour le moment. Parraine un ami pour gagner tes premiers euros.
            </Text>
          ) : (
            <View className="gap-3">
              {transactions.map((tx) => (
                <View key={tx.id} className="flex-row items-center justify-between py-2 border-b border-border">
                  <View className="flex-1">
                    <Text className="text-foreground text-sm">{tx.reason ?? tx.type}</Text>
                    <Text className="text-xs text-muted mt-0.5">
                      {new Date(tx.created_at).toLocaleDateString("fr-FR", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </Text>
                  </View>
                  <Text
                    className={`font-mono font-semibold ${
                      tx.type.startsWith("credit") ? "text-secondary" : "text-muted"
                    }`}
                  >
                    {tx.type.startsWith("credit") ? "+" : "−"}
                    {tx.currency === "eur" ? `${(tx.amount / 100).toFixed(2)} €` : `${tx.amount} pts`}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
