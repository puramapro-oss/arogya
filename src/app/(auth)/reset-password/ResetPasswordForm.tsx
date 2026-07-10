"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { traduireErreurAuth } from "@/lib/auth-errors";
import { passwordSchema } from "@/lib/auth-validation";
import { ROUTES } from "@/lib/routes";
import { getSupabaseBrowser } from "@/lib/supabase";

const schema = z
  .object({
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: "Les mots de passe ne correspondent pas.",
    path: ["confirm"],
  });

type SessionStatus = "checking" | "invalid" | "valid";

export function ResetPasswordForm() {
  const router = useRouter();
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseBrowser();
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      setSessionStatus(data.session ? "valid" : "invalid");
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrors({});

    const parsed = schema.safeParse({ password, confirm });
    if (!parsed.success) {
      const fieldErrors: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path[0] as keyof typeof errors;
        if (path) fieldErrors[path] = issue.message;
      }
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowser();
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) {
        setErrors({ form: traduireErreurAuth(error.message, "reset") });
        setLoading(false);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.push(ROUTES.dashboard);
        router.refresh();
      }, 1500);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : "Erreur inattendue." });
      setLoading(false);
    }
  };

  if (sessionStatus === "checking") {
    return (
      <div className="flex items-center justify-center py-8" data-testid="reset-password-loading">
        <Spinner />
      </div>
    );
  }

  if (sessionStatus === "invalid") {
    return (
      <div
        className="rounded-[var(--radius-md)] border border-red-200 bg-red-50 dark:bg-red-900/20 dark:border-red-900 px-4 py-5 text-sm text-red-700 dark:text-red-200"
        role="alert"
        data-testid="reset-password-invalid"
      >
        <p className="font-medium mb-1">Lien expiré ou invalide</p>
        <p className="mb-3">Demande un nouveau lien de réinitialisation.</p>
        <Link href={ROUTES.forgotPassword} className="font-medium underline">
          Recevoir un nouveau lien
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div
        className="rounded-[var(--radius-md)] border border-[var(--secondary-soft)] bg-emerald-50 dark:bg-emerald-900/20 px-4 py-5 text-sm"
        role="status"
        data-testid="reset-password-success"
      >
        <p className="font-medium mb-1 text-[var(--foreground)]">Mot de passe mis à jour</p>
        <p className="text-[var(--muted)]">Redirection vers ton espace...</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4" data-testid="reset-password-form">
      <Input
        label="Nouveau mot de passe"
        type="password"
        autoComplete="new-password"
        name="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        placeholder="8 caractères, 1 majuscule, 1 chiffre"
        hint="Au moins 8 caractères, dont une majuscule et un chiffre."
        required
        data-testid="reset-password-password"
      />
      <Input
        label="Confirme le mot de passe"
        type="password"
        autoComplete="new-password"
        name="confirm"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
        placeholder="••••••••"
        required
        data-testid="reset-password-confirm"
      />
      {errors.form && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert" data-testid="reset-password-error">
          {errors.form}
        </p>
      )}
      <Button type="submit" size="lg" fullWidth loading={loading} data-testid="reset-password-submit">
        Mettre à jour mon mot de passe
      </Button>
    </form>
  );
}
