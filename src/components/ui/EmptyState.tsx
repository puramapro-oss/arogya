import type { LucideIcon } from "lucide-react";
import { Icon } from "./Icon";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

// h2 (pas h3) — utilisé directement après le <h1> de page sur la plupart des
// écrans consommateurs (cercles, boutique), sans niveau intermédiaire. h3 y
// cassait l'ordre des titres (heading-order, trouvé par l'audit axe-core P6).
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 px-6 text-center">
      <div className="glass w-14 h-14 rounded-full flex items-center justify-center" aria-hidden="true">
        <Icon icon={icon} size={24} className="text-[var(--muted)]" />
      </div>
      <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
      {description && (
        <p className="max-w-xs text-sm text-[var(--muted)] leading-relaxed">{description}</p>
      )}
      {action && (
        <button type="button" onClick={action.onClick} className="btn-secondary mt-2">
          {action.label}
        </button>
      )}
    </div>
  );
}
