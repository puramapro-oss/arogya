import type { LucideIcon, LucideProps } from "lucide-react";

export interface IconProps extends Omit<LucideProps, "size"> {
  icon: LucideIcon;
  size?: 12 | 16 | 20 | 24 | 32;
  label?: string;
}

/** Wrapper Lucide — tailles/trait standardisés (CLAUDE-2.md §9 : stroke 1.5, aria-label icon-only). */
export function Icon({ icon: LucideIconComponent, size = 20, label, className, ...props }: IconProps) {
  return (
    <LucideIconComponent
      size={size}
      strokeWidth={1.5}
      className={className}
      aria-hidden={!label}
      aria-label={label}
      role={label ? "img" : undefined}
      {...props}
    />
  );
}
