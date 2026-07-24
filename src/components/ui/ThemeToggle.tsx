"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Moon, Sun, Contrast } from "lucide-react";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  className?: string;
}

type ThemeName = "light" | "dark" | "oled";
const CYCLE: ThemeName[] = ["dark", "oled", "light"];
const LABELS: Record<ThemeName, string> = {
  dark: "Thème sombre",
  oled: "Thème OLED (noir pur)",
  light: "Thème clair",
};
const ICONS: Record<ThemeName, typeof Sun> = { dark: Moon, oled: Contrast, light: Sun };

export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return <div className={cn("w-10 h-10 rounded-full glass", className)} aria-hidden />;
  }

  const current: ThemeName = (theme as ThemeName) in ICONS ? (theme as ThemeName) : "dark";
  const Icon = ICONS[current];
  const next = CYCLE[(CYCLE.indexOf(current) + 1) % CYCLE.length];

  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`${LABELS[current]} — passer au thème suivant (${LABELS[next]})`}
      data-testid="theme-toggle"
      data-theme-current={current}
      className={cn(
        "glass-hover glass w-10 h-10 rounded-full flex items-center justify-center transition-transform active:scale-[0.94]",
        className
      )}
    >
      <Icon size={18} strokeWidth={1.5} className="text-[var(--foreground)]" />
    </button>
  );
}
