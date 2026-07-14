"use client";

import { useRef, useState, type ReactNode, type MouseEvent } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { puramaSpring } from "@/lib/motion";
import { cn } from "@/lib/utils";

const MotionLink = motion.create(Link);

interface MagneticButtonProps {
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  className?: string;
  strength?: number;
  "data-testid"?: string;
}

/**
 * CTA "magnétique" — suit légèrement le curseur au survol (desktop only, un
 * `mousemove` ne se déclenche jamais sur touch donc neutre sur mobile).
 * `href` → rendu en `<Link>` Next (navigation client-side + prefetch
 * préservés), `onClick` seul → `<button>`. Usage : 1 CTA fort par écran (ex:
 * "Commencer" sur l'accueil), pas un remplacement de Button.tsx partout.
 */
export function MagneticButton({
  children,
  onClick,
  href,
  className,
  strength = 0.3,
  "data-testid": testId,
}: MagneticButtonProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  function handleMouseMove(e: MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left - rect.width / 2) * strength;
    const y = (e.clientY - rect.top - rect.height / 2) * strength;
    setOffset({ x, y });
  }

  const resetOffset = () => setOffset({ x: 0, y: 0 });
  // Texte foncé fixe, pas blanc : --primary/--secondary sont trop clairs pour
  // du blanc (contraste WCAG mesuré 2.4-2.5 < seuil AA 4.5, audit Lighthouse P6).
  const className_ = cn(
    "inline-flex items-center justify-center px-6 py-3 rounded-[var(--radius-pill)] font-medium text-[#0A0A0F]",
    className
  );
  const style = { background: "var(--gradient-primary)" };

  if (href) {
    return (
      <MotionLink
        href={href}
        onMouseMove={handleMouseMove}
        onMouseLeave={resetOffset}
        animate={{ x: offset.x, y: offset.y }}
        transition={puramaSpring.snappy}
        className={className_}
        style={style}
        data-testid={testId}
      >
        {children}
      </MotionLink>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={resetOffset}
      animate={{ x: offset.x, y: offset.y }}
      transition={puramaSpring.snappy}
      className={className_}
      style={style}
      data-testid={testId}
    >
      {children}
    </motion.button>
  );
}
