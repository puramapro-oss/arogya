import { cn } from "@/lib/utils";

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn("rounded-[var(--radius-md)] bg-[var(--surface)] animate-shimmer", className)}
      aria-hidden="true"
    />
  );
}
