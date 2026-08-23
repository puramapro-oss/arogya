"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ROUTES } from "@/lib/routes";
import { CHAT_SAV_WELCOME } from "@/lib/faq";
import AIDisclosure from "@/lib/legal/components/AIDisclosure";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface SavChatWidgetProps {
  isAuthed: boolean;
}

export function SavChatWidget({ isAuthed }: SavChatWidgetProps) {
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", content: CHAT_SAV_WELCOME }]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isAuthed) {
    return (
      <div className="glass p-6 text-center space-y-3" data-testid="sav-chat-login-cta">
        <p className="text-sm text-[var(--muted)]">
          Connecte-toi pour discuter en direct avec le support, ou écris à{" "}
          <a href="mailto:contact@arogya.purama.dev" className="text-[var(--primary)] underline">
            contact@arogya.purama.dev
          </a>
          .
        </p>
        <Link href={`${ROUTES.login}?next=${ROUTES.aide}`} className="btn-primary inline-block">
          Se connecter
        </Link>
      </div>
    );
  }

  async function handleSend() {
    const message = input.trim();
    if (!message || loading) return;
    setInput("");
    setError(null);
    setMessages((prev) => [...prev, { role: "user", content: message }]);
    setLoading(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Le support n'a pas pu répondre.");
        return;
      }
      setConversationId(data.conversationId);
      setMessages((prev) => [...prev, { role: "assistant", content: data.reply }]);
    } catch {
      setError("Erreur réseau, réessaie.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="glass p-4 sm:p-6 space-y-4" data-testid="sav-chat-widget">
      <AIDisclosure appName="AROGYA" className="text-xs text-[var(--muted)]" />
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            data-testid={m.role === "user" ? "sav-message-user" : "sav-message-assistant"}
            className={`text-sm p-3 rounded-[var(--radius-md)] max-w-[85%] ${
              m.role === "user"
                ? "bg-[var(--primary)] text-[#0A0A0F] ml-auto"
                : "bg-[var(--surface)] text-[var(--foreground)]"
            }`}
          >
            {m.content}
          </div>
        ))}
      </div>

      {error && (
        <p className="text-xs text-red-500" role="alert">
          {error}
        </p>
      )}

      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSend();
          }}
          placeholder="Ta question..."
          data-testid="sav-chat-input"
          disabled={loading}
        />
        <Button onClick={handleSend} loading={loading} data-testid="sav-chat-send">
          Envoyer
        </Button>
      </div>
    </div>
  );
}
