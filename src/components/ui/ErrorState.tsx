import { AlertCircle } from "lucide-react";

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Une erreur est survenue",
  description = "Réessaie dans quelques instants. Si le problème persiste, contacte le support.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 px-6 text-center" role="alert">
      <div className="glass w-14 h-14 rounded-full flex items-center justify-center" aria-hidden="true">
        <AlertCircle size={24} strokeWidth={1.5} className="text-red-400" />
      </div>
      <h3 className="text-base font-semibold text-[var(--foreground)]">{title}</h3>
      <p className="max-w-xs text-sm text-[var(--muted)] leading-relaxed">{description}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-secondary mt-2">
          Réessayer
        </button>
      )}
    </div>
  );
}
