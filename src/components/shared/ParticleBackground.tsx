"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { getPalette, APP_SEED } from "@/lib/palette";

const MeshGradient = dynamic(
  () => import("@paper-design/shaders-react").then((m) => m.MeshGradient),
  { ssr: false }
);

interface ParticleBackgroundProps {
  variant?: "hero" | "ambient" | "celebrate" | "focus";
  className?: string;
  overlayOpacity?: number;
}

/**
 * Fond animé multisensoriel (BRIEF module 22) — opt-in par écran, jamais monté globalement
 * (coût WebGL/bundle réservé aux écrans immersifs : cercles d'intention, sommeil).
 * Fallback CSS statique si WebGL indisponible, respecte prefers-reduced-motion, se met en
 * pause quand l&apos;onglet est masqué.
 */
export function ParticleBackground({
  variant = "ambient",
  className = "",
  overlayOpacity = 0,
}: ParticleBackgroundProps) {
  const [webgl, setWebgl] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [visible, setVisible] = useState(true);
  const palette = useMemo(() => getPalette(APP_SEED, variant), [variant]);

  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWebgl(!!(c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch {
      setWebgl(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onVisibility = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  if (!webgl) {
    return (
      <div
        className={`absolute inset-0 pointer-events-none ${className}`}
        style={{ background: palette.colorBack }}
        aria-hidden
      >
        {overlayOpacity > 0 && (
          <div className="absolute inset-0 bg-black" style={{ opacity: overlayOpacity }} />
        )}
      </div>
    );
  }

  const speed = reduced || !visible ? 0 : palette.speed;

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}
      style={{ background: palette.colorBack }}
      aria-hidden
    >
      <MeshGradient
        colors={palette.colors}
        distortion={palette.distortion}
        swirl={palette.swirl}
        speed={speed}
        style={{ width: "100%", height: "100%" }}
      />
      {overlayOpacity > 0 && (
        <div className="absolute inset-0 bg-black" style={{ opacity: overlayOpacity }} />
      )}
    </div>
  );
}
