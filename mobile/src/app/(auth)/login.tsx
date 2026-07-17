import { useState } from "react";
import { Link } from "expo-router";
import { View, Text, TextInput, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { traduireErreurAuth } from "@/lib/auth-errors";

const schema = z.object({
  email: z.string().email("Adresse email invalide."),
  password: z.string().min(8, "Au moins 8 caractères."),
});

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setErrors({});
    const parsed = schema.safeParse({ email, password });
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
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error) {
      setErrors({ form: traduireErreurAuth(error.message, "login") });
      setLoading(false);
      return;
    }
    // La session est captée par onAuthStateChange (auth-store) → (auth)/_layout
    // redirige automatiquement vers (tabs), pas de navigation impérative ici.
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background"
    >
      <View className="flex-1 justify-center px-6 gap-4">
        <Text className="text-2xl font-semibold text-foreground mb-1">Bon retour parmi nous</Text>
        <Text className="text-muted mb-4">Connecte-toi pour retrouver ton espace.</Text>

        <View className="gap-1.5">
          <Text className="text-sm text-foreground">Email</Text>
          <TextInput
            testID="login-email"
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
            testID="login-password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            placeholder="••••••••"
            placeholderTextColor="rgba(245,245,250,0.4)"
            className="h-12 px-4 rounded-2xl bg-surface border border-border text-foreground"
          />
          {errors.password && <Text className="text-xs text-red-500">{errors.password}</Text>}
        </View>

        {errors.form && (
          <Text testID="login-error" className="text-sm text-red-500" accessibilityRole="alert">
            {errors.form}
          </Text>
        )}

        <Pressable
          testID="login-submit"
          onPress={onSubmit}
          disabled={loading}
          className="h-12 rounded-full bg-primary items-center justify-center mt-2 disabled:opacity-60"
        >
          {loading ? <ActivityIndicator color="#0A0A0F" /> : <Text className="text-[#0A0A0F] font-medium">Se connecter</Text>}
        </Pressable>

        <Link href="/(auth)/signup" className="text-center text-sm text-muted mt-4">
          Pas encore de compte ? <Text className="text-primary underline">Crée le tien</Text>
        </Link>
      </View>
    </KeyboardAvoidingView>
  );
}
