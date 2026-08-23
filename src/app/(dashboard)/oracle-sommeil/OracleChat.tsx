"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Moon, Send } from "lucide-react";
import { Spinner } from "@/components/ui/Spinner";
import { ORACLE_SOMMEIL_WELCOME } from "@/lib/oracle-sommeil";
import AIDisclosure from "@/lib/legal/components/AIDisclosure";

export interface OracleMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface OracleChatProps {
  conversationId: string | null;
  initialMessages: OracleMessage[];
  canAct: boolean;
}

export function OracleChat({ conversationId, initialMessages, canAct }: OracleChatProps) {
  const [messages, setMessages] = useState<OracleMessage[]>(initialMessages);
  const [convId, setConvId] = useState<string | null>(conversationId);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    const optimistic: OracleMessage = { id: `tmp-${Date.now()}`, role: "user", content: text };
    setMessages((prev) => [...prev, optimistic]);
    setInput("");

    try {
      const res = await fetch("/api/ai/oracle-sommeil", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: convId ?? undefined, message: text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Une erreur est survenue.");
        setSending(false);
        return;
      }
      setConvId(data.conversationId);
      setMessages((prev) => [
        ...prev,
        { id: `reply-${Date.now()}`, role: "assistant", content: data.reply },
      ]);
    } catch {
      setError("Connexion impossible. Réessaie.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 glass rounded-[var(--radius-lg)] overflow-hidden">
      <AIDisclosure
        appName="AROGYA"
        extra="Ne remplace pas un avis médical."
        className="px-4 pt-3 text-xs text-[var(--muted)]"
      />
      <div
        ref={scrollRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Conversation avec l'Oracle du sommeil"
        className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4"
      >
        {messages.length === 0 && (
          <div className="flex flex-col items-center text-center gap-3 py-12 px-6">
            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--surface)]">
              <Moon size={22} strokeWidth={1.5} className="text-[var(--primary)]" aria-hidden="true" />
            </div>
            <p className="text-sm text-[var(--muted)] max-w-sm leading-relaxed">
              {ORACLE_SOMMEIL_WELCOME}
            </p>
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            data-testid={m.role === "user" ? "oracle-message-user" : "oracle-message-assistant"}
          >
            <div
              className={`max-w-[85%] rounded-[var(--radius-md)] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === "user"
                  ? "bg-[var(--primary)] text-[#0A0A0F]"
                  : "bg-[var(--surface)] text-[var(--foreground)]"
              }`}
            >
              {m.content}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex justify-start">
            <div className="bg-[var(--surface)] rounded-[var(--radius-md)] px-4 py-2.5">
              <Spinner size={16} />
            </div>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="px-4 pb-2 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      {canAct ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2 p-3 border-t border-[var(--border)]"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Pose ta question sur le sommeil…"
            disabled={sending}
            className="flex-1 h-11 px-4 rounded-full bg-[var(--surface)] text-[var(--foreground)] border border-[var(--border)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--primary)]"
            data-testid="oracle-input"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Envoyer"
            className="w-11 h-11 shrink-0 rounded-full bg-[var(--primary)] text-[#0A0A0F] flex items-center justify-center disabled:opacity-50"
            data-testid="oracle-send"
          >
            <Send size={18} strokeWidth={1.5} />
          </button>
        </form>
      ) : (
        <div className="p-4 border-t border-[var(--border)] text-center space-y-2">
          <p className="text-sm text-[var(--muted)]">
            Ton essai est terminé. Abonne-toi pour continuer à parler à l&apos;Oracle.
          </p>
          <Link href="/pricing" className="btn-primary inline-block">
            Voir les tarifs
          </Link>
        </div>
      )}
    </div>
  );
}
