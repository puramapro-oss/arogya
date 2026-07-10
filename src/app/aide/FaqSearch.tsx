"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/Input";
import { EmptyState } from "@/components/ui/EmptyState";
import { Search } from "lucide-react";
import type { FaqCategory } from "@/lib/faq";

interface FaqSearchProps {
  categories: FaqCategory[];
}

export function FaqSearch({ categories }: FaqSearchProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((cat) => ({
        ...cat,
        entries: cat.entries.filter(
          (e) => e.question.toLowerCase().includes(q) || e.answer.toLowerCase().includes(q)
        ),
      }))
      .filter((cat) => cat.entries.length > 0);
  }, [categories, query]);

  const totalResults = filtered.reduce((sum, cat) => sum + cat.entries.length, 0);

  return (
    <div className="space-y-6">
      <Input
        placeholder="Rechercher dans la FAQ..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        data-testid="faq-search"
        aria-label="Rechercher dans la FAQ"
      />

      {totalResults === 0 ? (
        <EmptyState
          icon={Search}
          title="Aucun résultat"
          description="Essaie un autre mot-clé, ou écris directement à contact@arogya.purama.dev."
        />
      ) : (
        <div className="space-y-8">
          {filtered.map((cat) => (
            <section key={cat.id} data-testid={`faq-category-${cat.id}`}>
              <h2 className="text-lg font-semibold text-[var(--foreground)] mb-3">{cat.label}</h2>
              <div className="space-y-3">
                {cat.entries.map((entry) => (
                  <details key={entry.id} className="glass p-4 group" data-testid={`faq-entry-${entry.id}`}>
                    <summary className="cursor-pointer font-medium text-[var(--foreground)] list-none flex items-center justify-between">
                      {entry.question}
                      <span className="text-[var(--muted)] group-open:rotate-45 transition-transform" aria-hidden="true">
                        +
                      </span>
                    </summary>
                    <p className="text-sm text-[var(--muted)] mt-3 leading-relaxed">{entry.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
