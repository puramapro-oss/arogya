import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "default" | "primary" | "success" | "warning" | "danger" | "gold";

const variantStyles: Record<Variant, string> = {
  default: "bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]",
  primary: "bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30",
  success: "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30",
  warning: "bg-amber-500/15 text-amber-400 border border-amber-500/30",
  danger: "bg-red-500/15 text-red-400 border border-red-500/30",
  gold: "bg-[#FFD700]/15 text-[#FFD700] border border-[#FFD700]/30",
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
