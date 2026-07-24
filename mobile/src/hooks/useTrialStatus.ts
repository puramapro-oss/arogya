/**
 * AROGYA mobile — Trial status hook.
 * Centralizes trial expiry logic (date math, status inference) for reuse across
 * dashboard, Oracle chat, circle creation flows.
 */
import { useState, useEffect, useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/store/auth-store";

interface TrialStatus {
  isTrialing: boolean;
  daysLeft: number | null;
  expiresAt: string | null;
  showWarning: boolean;
  loading: boolean;
}

function daysUntil(isoDate: string): number {
  const ms = new Date(isoDate).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / (24 * 3600 * 1000)));
}

export function useTrialStatus(): TrialStatus {
  const user = useAuthStore((s) => s.user);
  const [status, setStatus] = useState<TrialStatus>({
    isTrialing: false,
    daysLeft: null,
    expiresAt: null,
    showWarning: false,
    loading: true,
  });

  const load = useCallback(async () => {
    if (!user) {
      setStatus({ isTrialing: false, daysLeft: null, expiresAt: null, showWarning: false, loading: false });
      return;
    }

    const [{ data: sub }, { data: profile }] = await Promise.all([
      supabase.from("subscriptions").select("status, trial_end").eq("user_id", user.id).maybeSingle(),
      supabase.from("profiles").select("trial_ends_at").eq("id", user.id).maybeSingle(),
    ]);

    const subscription = sub as { status: string; trial_end: string | null } | null;
    const trialEnd = subscription?.trial_end ?? profile?.trial_ends_at ?? null;
    const daysLeft = trialEnd ? daysUntil(trialEnd) : null;
    const isTrialing = subscription?.status === "trialing" || (daysLeft !== null && daysLeft > 0);
    const showWarning = isTrialing && daysLeft !== null && daysLeft <= 3;

    setStatus({ isTrialing, daysLeft, expiresAt: trialEnd, showWarning, loading: false });
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Refetch on tab focus — subscription/trial can change outside this screen's
  // lifetime (Stripe portal, subscribe-return deep link), a mount-only fetch
  // would show stale status after the user comes back from paying.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return status;
}
