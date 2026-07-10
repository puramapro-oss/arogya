import Link from "next/link";
import { ROUTES } from "@/lib/routes";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { NavLink } from "./NavLink";
import { UserAvatar } from "./UserAvatar";

interface AppHeaderProps {
  displayName: string;
  email?: string | null;
}

/**
 * Header /dashboard — onglets primaires + avatar.
 * Personnalise les NavLink selon les sections de l'app.
 */
export function AppHeader({ displayName, email }: AppHeaderProps) {
  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]/80 backdrop-blur-md sticky top-0 z-30">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
        <Link href={ROUTES.dashboard} className="flex items-center gap-2 shrink-0">
          <span
            className="inline-block w-7 h-7 rounded-full"
            style={{ background: "var(--gradient-primary)" }}
            aria-hidden="true"
          />
          <span className="font-semibold text-xl">{"AROGYA"}</span>
        </Link>

        <nav
          aria-label="Navigation principale"
          className="flex items-center gap-1 overflow-x-auto"
        >
          <NavLink href={ROUTES.dashboard} exact>
            Accueil
          </NavLink>
          <NavLink href="/wallet">Wallet</NavLink>
          <NavLink href={ROUTES.boutique}>Boutique</NavLink>
          <NavLink href="/referral">Parrainage</NavLink>
          <NavLink href={ROUTES.ecosystem}>Écosystème</NavLink>
          <NavLink href={ROUTES.aide}>Aide</NavLink>
          <NavLink href="/parametres">Paramètres</NavLink>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeToggle />
          <UserAvatar name={displayName} email={email} />
        </div>
      </div>
    </header>
  );
}
