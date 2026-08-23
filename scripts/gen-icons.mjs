/**
 * Génère les icônes PWA d'AROGYA (public/icon-*.png) à partir des vrais
 * tokens de design (--primary/--secondary, globals.css) — gradient + glyphe,
 * jamais Pollinations/image générée (CLAUDE.md §3 "JAMAIS Pollinations dans
 * le design app"). Idempotent, à relancer si les couleurs de marque changent.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const PRIMARY = "#10B981";
const SECONDARY = "#06B6D4";
const OUT_DIR = path.join(process.cwd(), "public");

function svgIcon({ size, padding = 0 }) {
  const inner = size - padding * 2;
  const fontSize = Math.round(inner * 0.52);
  return `
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${PRIMARY}"/>
      <stop offset="100%" stop-color="${SECONDARY}"/>
    </linearGradient>
  </defs>
  <rect width="${size}" height="${size}" fill="#0A0A0F"/>
  <circle cx="${size / 2}" cy="${size / 2}" r="${inner / 2}" fill="url(#g)"/>
  <text x="50%" y="50%" font-family="system-ui, -apple-system, sans-serif" font-weight="700"
        font-size="${fontSize}" fill="#0A0A0F" text-anchor="middle" dominant-baseline="central">A</text>
</svg>`.trim();
}

async function writePng(name, size, opts = {}) {
  const svg = svgIcon({ size, ...opts });
  const buf = await sharp(Buffer.from(svg)).png().toBuffer();
  await writeFile(path.join(OUT_DIR, name), buf);
  console.error(`✓ ${name} (${size}x${size})`);
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  await writePng("icon-192.png", 192);
  await writePng("icon-512.png", 512);
  // Maskable : padding ~10% pour respecter la "safe zone" Android adaptive icons.
  await writePng("icon-maskable-192.png", 192, { padding: 19 });
  await writePng("icon-maskable-512.png", 512, { padding: 51 });
  await writePng("apple-touch-icon.png", 180);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
