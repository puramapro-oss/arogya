import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const metadata: Metadata = {
  title: "Nouveau mot de passe",
  description: "Choisis un nouveau mot de passe pour ton compte AROGYA.",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Nouveau mot de passe"
      subtitle="Choisis un mot de passe robuste pour ton compte."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
