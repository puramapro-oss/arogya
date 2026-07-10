/**
 * Générateur de palette déterministe (PURAMA Design System V1 — PURAMA_MASTER_UPGRADE.md §1).
 * Même seed = même palette à vie. Utilisé uniquement par ParticleBackground (mesh gradient
 * décoratif) — les couleurs de marque fixes (--primary/--secondary) restent définies dans
 * globals.css et ne dépendent pas de ce générateur.
 */

export type PuramaMood =
  | "wellness-calm"
  | "nature-earth"
  | "water-ocean"
  | "spiritual-divine"
  | "cosmic-aether"
  | "tech-cyber";

type ShaderVariant = "hero" | "ambient" | "celebrate" | "focus";

interface MoodDefinition {
  hueRanges: Array<[number, number]>;
  saturation: [number, number];
  lightness: [number, number];
  colorBackHSL: [number, number, number];
  distortion: [number, number];
  swirl: [number, number];
  speed: [number, number];
  modifiers: Record<string, Partial<MoodDefinition>>;
}

// Seules les moods pertinentes pour l'écosystème bien-être/santé PURAMA sont incluses ici
// (AROGYA n'a besoin que de wellness-calm ; les autres restent disponibles si une future
// app soeur importe ce module avec un seed différent).
const PURAMA_MOODS: Record<PuramaMood, MoodDefinition> = {
  "wellness-calm": {
    hueRanges: [[140, 170], [40, 60], [25, 40], [60, 90]],
    saturation: [35, 70],
    lightness: [50, 88],
    colorBackHSL: [150, 40, 20],
    distortion: [0.4, 0.7],
    swirl: [0.3, 0.5],
    speed: [0.05, 0.1],
    modifiers: {
      soft: { saturation: [25, 50], speed: [0.03, 0.07] },
      natural: { hueRanges: [[80, 120], [40, 60], [20, 40], [340, 360]] },
    },
  },
  "nature-earth": {
    hueRanges: [[90, 140], [20, 40], [40, 60], [15, 35]],
    saturation: [40, 75],
    lightness: [20, 75],
    colorBackHSL: [30, 20, 12],
    distortion: [0.6, 0.9],
    swirl: [0.4, 0.6],
    speed: [0.07, 0.12],
    modifiers: { forest: { hueRanges: [[100, 140], [80, 100], [30, 50], [0, 20]] } },
  },
  "water-ocean": {
    hueRanges: [[190, 220], [170, 185], [0, 10], [200, 230]],
    saturation: [40, 85],
    lightness: [30, 88],
    colorBackHSL: [205, 80, 12],
    distortion: [0.4, 0.7],
    swirl: [0.3, 0.5],
    speed: [0.04, 0.09],
    modifiers: { deep: { lightness: [15, 55], colorBackHSL: [215, 85, 8] } },
  },
  "spiritual-divine": {
    hueRanges: [[260, 285], [40, 55], [0, 10], [220, 240]],
    saturation: [50, 90],
    lightness: [20, 90],
    colorBackHSL: [250, 50, 12],
    distortion: [0.8, 1.1],
    swirl: [0.6, 0.8],
    speed: [0.1, 0.18],
    modifiers: { divine: { saturation: [60, 90], lightness: [40, 85] } },
  },
  "cosmic-aether": {
    hueRanges: [[260, 295], [0, 10], [275, 310], [220, 250]],
    saturation: [40, 85],
    lightness: [15, 85],
    colorBackHSL: [255, 60, 8],
    distortion: [1.0, 1.4],
    swirl: [0.8, 1.1],
    speed: [0.15, 0.22],
    modifiers: { nebula: { saturation: [60, 95], distortion: [1.2, 1.6] } },
  },
  "tech-cyber": {
    hueRanges: [[220, 260], [180, 200], [280, 320], [0, 10]],
    saturation: [70, 100],
    lightness: [5, 65],
    colorBackHSL: [230, 60, 5],
    distortion: [0.9, 1.3],
    swirl: [0.7, 1.0],
    speed: [0.18, 0.28],
    modifiers: { neon: { saturation: [85, 100], lightness: [40, 70] } },
  },
};

const SHADER_VARIANTS: Record<ShaderVariant, { distortionMult: number; swirlMult: number; speedMult: number }> = {
  hero: { distortionMult: 1.1, swirlMult: 1.1, speedMult: 1.2 },
  ambient: { distortionMult: 0.5, swirlMult: 0.5, speedMult: 0.3 },
  celebrate: { distortionMult: 1.3, swirlMult: 1.4, speedMult: 1.6 },
  focus: { distortionMult: 0.3, swirlMult: 0.3, speedMult: 0.2 },
};

export interface GeneratedPalette {
  colors: [string, string, string, string];
  colorBack: string;
  distortion: number;
  swirl: number;
  speed: number;
}

function xmur3(str: string): () => number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function hslToHex(h: number, s: number, l: number): string {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, Math.min(9 - k, 1)));
    return Math.round(255 * c).toString(16).padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function pickInRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

function pickHue(rng: () => number, range: [number, number]): number {
  const [min, max] = range;
  if (min > max) {
    const total = 360 - min + max;
    return (min + rng() * total) % 360;
  }
  return pickInRange(rng, min, max);
}

function parseSeed(seed: string): { mood: PuramaMood; modifier: string | null } {
  const parts = seed.toLowerCase().trim().split("-");
  const moodKeys = Object.keys(PURAMA_MOODS) as PuramaMood[];
  const twoTokens = `${parts[0]}-${parts[1]}`;
  let foundMood: PuramaMood = "wellness-calm";
  let remaining = parts;
  if (moodKeys.includes(twoTokens as PuramaMood)) {
    foundMood = twoTokens as PuramaMood;
    remaining = parts.slice(2);
  } else if (moodKeys.includes(parts[0] as PuramaMood)) {
    foundMood = parts[0] as PuramaMood;
    remaining = parts.slice(1);
  }
  const mods = Object.keys(PURAMA_MOODS[foundMood].modifiers);
  const modifier = remaining.length > 1 && mods.includes(remaining[0]) ? remaining[0] : null;
  return { mood: foundMood, modifier };
}

function mergeDefs(base: MoodDefinition, over?: Partial<MoodDefinition>): MoodDefinition {
  return over ? { ...base, ...over, modifiers: base.modifiers } : base;
}

export function generatePalette(seed: string, variant: ShaderVariant = "ambient"): GeneratedPalette {
  const { mood, modifier } = parseSeed(seed);
  const baseMood = PURAMA_MOODS[mood];
  const def = mergeDefs(baseMood, modifier ? baseMood.modifiers[modifier] : undefined);
  const rng = xmur3(seed);
  const colors = def.hueRanges.map((range) => {
    const h = pickHue(rng, range);
    const s = pickInRange(rng, def.saturation[0], def.saturation[1]);
    const l = pickInRange(rng, def.lightness[0], def.lightness[1]);
    return hslToHex(h, s, l);
  }) as [string, string, string, string];
  const [bh, bs, bl] = def.colorBackHSL;
  const vm = SHADER_VARIANTS[variant];
  return {
    colors,
    colorBack: hslToHex(bh, bs, bl),
    distortion: Math.max(0, Math.min(2, pickInRange(rng, def.distortion[0], def.distortion[1]) * vm.distortionMult)),
    swirl: Math.max(0, Math.min(2, pickInRange(rng, def.swirl[0], def.swirl[1]) * vm.swirlMult)),
    speed: Math.max(0, Math.min(1, pickInRange(rng, def.speed[0], def.speed[1]) * vm.speedMult)),
  };
}

const cache = new Map<string, GeneratedPalette>();
export function getPalette(seed: string, variant: ShaderVariant = "ambient"): GeneratedPalette {
  const key = `${seed}::${variant}`;
  if (!cache.has(key)) cache.set(key, generatePalette(seed, variant));
  return cache.get(key)!;
}

export const APP_SEED = process.env.NEXT_PUBLIC_PALETTE_SEED || "wellness-calm-arogya";
