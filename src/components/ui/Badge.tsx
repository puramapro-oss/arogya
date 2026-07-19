import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "primary" | "success" | "warning" | "danger" | "gold";

// Texte via variables CSS (globals.css) — teintes vives par défaut (dark/oled),
// assombries en thème clair pour rester >= 4.5:1 WCAG AA (audit accessibilité
// P6 : text-emerald-400/amber-400/red-400/#FFD700 fixes échouaient 1.3-2.4:1
// sur fond clair --background #FAFAF8, jamais vérifié avant cet audit).
const variantStyles: Record<Variant, string> = {
  default: "bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]",
  primary: "bg-[var(--primary)]/15 text-[var(--primary-text)] border border-[var(--primary)]/30",
  success: "bg-emerald-500/15 text-[var(--badge-success-text)] border border-emerald-500/30",
  warning: "bg-amber-500/15 text-[var(--badge-warning-text)] border border-amber-500/30",
  danger: "bg-red-500/15 text-[var(--badge-danger-text)] border border-red-500/30",
  gold: "bg-[#FFD700]/15 text-[var(--badge-gold-text)] border border-[#FFD700]/30",
};

export interface BadgeProps {
  children: ReactNode;
  variant?: Variant;
  className?: string;
}

export function Badge({ children, variant = "default", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
        variantStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
