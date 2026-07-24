import { useState, useCallback, useEffect, useRef } from "react";
import { View, Text, TextInput, Pressable, FlatList, KeyboardAvoidingView, Platform, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Moon, Send } from "lucide-react-native";
import { useAuthStore } from "@/store/auth-store";
import { supabase } from "@/lib/supabase";
import { apiFetch, APIError } from "@/lib/api";
import { PromenadeState } from "@/components/PromenadeState";
import { ORACLE_SOMMEIL_CONTEXT, ORACLE_SOMMEIL_WELCOME, DISTRESS_SAFETY_MESSAGE } from "@/lib/oracle-sommeil";

interface OracleMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface OracleState {
  conversationId: string | null;
  messages: OracleMessage[];
  loading: boolean;
  error: string | null;
}

export default function OracleSommeilScreen() {
  const user = useAuthStore((s) => s.user);
  const insets = useSafeAreaInsets();

  const [state, setState] = useState<OracleState>({
    conversationId: null,
    messages: [],
    loading: true,
    error: null,
  });
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [promenade, setPromenade] = useState(false);
  const flatListRef = useRef<FlatList>(null);

  const loadConversation = useCallback(async () => {
    if (!user) return;
    try {
      const { data: conversation, error: convErr } = await supabase
        .from("conversations")
        .select("id")
        .eq("user_id", user.id)
        .eq("context", ORACLE_SOMMEIL_CONTEXT)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (convErr) throw convErr;

      if (conversation) {
        const { data: messages, error: messagesErr } = await supabase
          .from("messages")
          .select("id, role, content, created_at")
          .eq("conversation_id", conversation.id)
          .order("created_at", { ascending: true });

        if (messagesErr) throw messagesErr;

        const filtered = (messages ?? [])
          .filter((m: { role: string }) => m.role !== "system")
          .map((m: { id: string; role: string; content: string }) => ({
            id: m.id,
            role: m.role as "user" | "assistant",
            content: m.content,
          }));

        setState({ conversationId: conversation.id, messages: filtered, loading: false, error: null });
      } else {
        setState({ conversationId: null, messages: [], loading: false, error: null });
      }
    } catch (err) {
      setState({ conversationId: null, messages: [], loading: false, error: "Impossible de charger la conversation." });
    }
  }, [user]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadConversation();
  }, [loadConversation]);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setSendError(null);
    setPromenade(false);

    const optimistic: OracleMessage = { id: `tmp-${Date.now()}`, role: "user", content: text };
    setState((prev) => ({ ...prev, messages: [...prev.messages, optimistic] }));
    setInput("");

    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      const { conversationId, reply } = await apiFetch<{ conversationId: string; reply: string }>(
        "/api/ai/oracle-sommeil",
        {
          method: "POST",
          body: { conversationId: state.conversationId ?? undefined, message: text },
        }
      );
      const assistantMsg: OracleMessage = { id: `reply-${Date.now()}`, role: "assistant", content: reply };
      setState((prev) => ({
        ...prev,
        conversationId,
        messages: [...prev.messages, assistantMsg],
      }));
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (err) {
      if (err instanceof APIError && err.code === "promenade") {
        setPromenade(true);
      } else {
        setSendError((err as Error).message);
      }
    } finally {
      setSending(false);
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
          testID="oracle-retry"
          onPress={loadConversation}
          className="h-11 px-5 rounded-full bg-primary items-center justify-center"
        >
          <Text className="text-[#0A0A0F] font-medium">Réessayer</Text>
        </Pressable>
      </View>
    );
  }

  const isDistressReply = (content: string) => content.includes("3114") && content.includes("prévention du suicide");

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top }}
    >
      <View className="px-4 py-3 border-b border-border">
        <Text className="text-2xl font-semibold text-foreground">Oracle du sommeil</Text>
      </View>

      <FlatList
        ref={flatListRef}
        data={state.messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 16, paddingBottom: insets.bottom + 80, gap: 12 }}
        ListEmptyComponent={
          <View className="items-center text-center gap-3 py-12 px-6">
            <View className="w-12 h-12 rounded-full flex items-center justify-center bg-surface">
              <Moon color="#10B981" size={22} strokeWidth={1.5} />
            </View>
            <Text className="text-sm text-muted text-center leading-relaxed">{ORACLE_SOMMEIL_WELCOME}</Text>
          </View>
        }
        renderItem={({ item }) => {
          const isUser = item.role === "user";
          const isDistress = !isUser && isDistressReply(item.content);

          return (
            <View className={`flex ${isUser ? "items-end" : "items-start"}`}>
              <View
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  isUser
                    ? "bg-primary"
                    : isDistress
                    ? "bg-red-500/10 border border-red-500/30"
                    : "bg-surface border border-border"
                }`}
              >
                <Text
                  className={`text-sm leading-relaxed ${
                    isUser ? "text-[#0A0A0F]" : isDistress ? "text-red-400" : "text-foreground"
                  }`}
                  testID={isUser ? "oracle-message-user" : "oracle-message-assistant"}
                >
                  {item.content}
                </Text>
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          sending ? (
            <View className="items-start">
              <View className="bg-surface rounded-2xl px-4 py-3 border border-border">
                <ActivityIndicator size={16} color="#10B981" />
              </View>
            </View>
          ) : null
        }
      />

      {promenade ? (
        <View
          className="border-t border-border bg-background py-6"
          style={{ paddingBottom: insets.bottom + 24 }}
        >
          <PromenadeState
            testID="oracle-promenade"
            message="Ton essai est terminé. Débloque ton accès pour continuer à échanger avec l'Oracle."
          />
        </View>
      ) : (
        <>
          {sendError && (
            <Text testID="oracle-send-error" className="px-4 pb-2 text-xs text-red-500 text-center">
              {sendError}
            </Text>
          )}

          <View className="flex-row items-center gap-2 px-4 pb-4 border-t border-border bg-background">
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Pose ta question sur le sommeil…"
              placeholderTextColor="rgba(245,245,250,0.4)"
              editable={!sending}
              testID="oracle-input"
              className="flex-1 h-11 px-4 rounded-full bg-surface border border-border text-foreground"
            />
            <Pressable
              onPress={send}
              disabled={sending || !input.trim()}
              testID="oracle-send"
              className="w-11 h-11 rounded-full bg-primary items-center justify-center disabled:opacity-50"
            >
              <Send color="#0A0A0F" size={18} strokeWidth={1.5} />
            </Pressable>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
