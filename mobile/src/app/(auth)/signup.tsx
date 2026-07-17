import { useState } from "react";
import { Link, useLocalSearchParams } from "expo-router";
import { View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { traduireErreurAuth } from "@/lib/auth-errors";
import { passwordSchema } from "@/lib/auth-validation";

const schema = z
  .object({
    fullName: z.string().min(2, "Au moins 2 caractères.").max(80),
    email: z.string().email("Adresse email invalide."),
    password: passwordSchema,
  })
  .strict();

export default function SignupScreen() {
  // Capture d'un lien de parrainage ouvert en deep link (arogya://signup?ref=CODE),
  // même champ referred_by_code que le web (cf handle_new_user(), migration 009/010).
  const { ref } = useLocalSearchParams<{ ref?: string }>();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ fullName?: string; email?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function onSubmit() {
    setErrors({});
    const parsed = schema.safeParse({ fullName, email, password });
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
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        data: {
          full_name: parsed.data.fullName,
          referred_by_code: ref ?? null,
        },
      },
    });
    if (error) {
      setErrors({ form: traduireErreurAuth(error.message, "signup") });
      setLoading(false);
      return;
    }
    // Autoconfirm actif sur ce VPS → session immédiate captée par onAuthStateChange.
    // Sinon (confirmation email requise) → écran de confirmation affiché ici.
    if (!data.session) setConfirmationSent(true);
    setLoading(false);
  }

  if (confirmationSent) {
    return (
      <View className="flex-1 justify-center px-6 bg-background">
        <View testID="signup-confirmation" accessibilityRole="alert" className="rounded-2xl border border-secondary bg-secondary/10 px-4 py-5">
          <Text className="font-medium text-foreground mb-1">Vérifie ta boîte mail</Text>
          <Text className="text-muted">
            On t&apos;a envoyé un lien à <Text className="text-foreground font-medium">{email}</Text>. Clique
            dessus pour activer ton compte.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background"
    >
      <View className="flex-1 justify-center px-6 gap-4">
        <Text className="text-2xl font-semibold text-foreground mb-1">Bienvenue chez AROGYA</Text>
        <Text className="text-muted mb-4">Crée ton espace en 30 secondes.</Text>

        <View className="gap-1.5">
          <Text className="text-sm text-foreground">Comment veux-tu qu&apos;on t&apos;appelle ?</Text>
          <TextInput
            testID="signup-name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Prénom"
            placeholderTextColor="rgba(245,245,250,0.4)"
            className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
          />
          {errors.fullName && <Text className="text-xs text-red-500">{errors.fullName}</Text>}
        </View>

        <View className="gap-1.5">
          <Text className="text-sm text-foreground">Email</Text>
          <TextInput
            testID="signup-email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="ton@email.fr"
            placeholderTextColor="rgba(245,245,250,0.4)"
            className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
          />
          {errors.email && <Text className="text-xs text-red-500">{errors.email}</Text>}
        </View>

        <View className="gap-1.5">
          <Text className="text-sm text-foreground">Mot de passe</Text>
          <TextInput
            testID="signup-password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            placeholder="8 caractères, 1 majuscule, 1 chiffre"
            placeholderTextColor="rgba(245,245,250,0.4)"
            className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
          />
          {errors.password && <Text className="text-xs text-red-500">{errors.password}</Text>}
        </View>

        {errors.form && (
          <Text testID="signup-error" className="text-sm text-red-500" accessibilityRole="alert">
            {errors.form}
          </Text>
        )}

        <Pressable
          testID="signup-submit"
          onPress={onSubmit}
          disabled={loading}
          className="h-12 rounded-full bg-primary items-center justify-center mt-2 disabled:opacity-60"
        >
          {loading ? <ActivityIndicator color="#0A0A0F" /> : <Text className="text-[#0A0A0F] font-medium">Créer mon espace</Text>}
        </Pressable>

        <Link href="/(auth)/login" className="text-center text-sm text-muted mt-4">
          Tu as déjà un compte ? <Text className="text-primary underline">Connecte-toi</Text>
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}
