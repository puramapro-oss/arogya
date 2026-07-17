/**
 * AROGYA mobile — IBAN validation (client-side only, no encryption).
 * Mirrors web src/lib/iban.ts isValidIban.
 */

/** Vérifie le format + la clé de contrôle mod-97 (ISO 7064) d'un IBAN. */
export function isValidIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;

  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));

  // mod-97 sur une chaîne potentiellement très longue : traiter par blocs.
  let remainder = numeric;
  while (remainder.length > 2) {
    const block = remainder.slice(0, 9);
    remainder = String(parseInt(block, 10) % 97) + remainder.slice(block.length);
  }
  return parseInt(remainder, 10) % 97 === 1;
}
