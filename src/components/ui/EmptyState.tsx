import type { LucideIcon } from "lucide-react";
import { Icon } from "./Icon";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 px-6 text-center">
      <div className="glass w-14 h-14 rounded-full flex items-center justify-center" aria-hidden="true">
        <Icon icon={icon} size={24} className="text-[var(--muted)]" />
      </div>
      <h3 className="text-base font-semibold text-[var(--foreground)]">{title}</h3>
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
