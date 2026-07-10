import { cn } from "@/lib/utils";

export interface SpinnerProps {
  size?: 16 | 20 | 24 | 32;
  className?: string;
}

export function Spinner({ size = 20, className }: SpinnerProps) {
  return (
    <span
      className={cn("inline-block border-2 border-current border-t-transparent rounded-full animate-spin", className)}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Chargement"
    />
  );
}
