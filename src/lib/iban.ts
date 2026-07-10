/**
 * AROGYA — IBAN : validation (mod-97, ISO 7064) + chiffrement au repos.
 * Chiffrement AES-256-GCM, clé `WALLET_IBAN_ENCRYPTION_KEY` (32 octets hex,
 * locale à AROGYA — jamais partagée écosystème, cf .env.local).
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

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

function getKey(): Buffer {
  const hex = process.env.WALLET_IBAN_ENCRYPTION_KEY;
  if (!hex || hex.length !== 64) {
    throw new Error(
      "[iban] WALLET_IBAN_ENCRYPTION_KEY manquante ou invalide (attendu : 32 octets hex, 64 caractères)."
    );
  }
  return Buffer.from(hex, "hex");
}

/** Renvoie `iv:authTag:ciphertext` (hex, séparés par `:`) — stocké tel quel en DB. */
export function encryptIban(iban: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(iban, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptIban(payload: string): string {
  const key = getKey();
  const [ivHex, authTagHex, dataHex] = payload.split(":");
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error("[iban] payload chiffré invalide (format attendu iv:authTag:ciphertext).");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/** Masque un IBAN pour affichage UI (garde pays + 4 derniers chiffres). */
export function maskIban(iban: string): string {
  const clean = iban.replace(/\s+/g, "").toUpperCase();
  if (clean.length < 8) return "••••";
  return `${clean.slice(0, 4)} •••• •••• ${clean.slice(-4)}`;
}
