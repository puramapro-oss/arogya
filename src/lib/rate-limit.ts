/**
 * AROGYA — Rate limiting (CLAUDE.md loi §2 "rate limit toutes API").
 *
 * Utilise Upstash Redis si UPSTASH_REDIS_REST_URL/TOKEN sont renseignés.
 * Sinon (pas encore provisionné, cf ERRORS.md) : no-op qui laisse toujours
 * passer — on préfère un endpoint temporairement non-protégé à un crash au
 * démarrage. Un seul warning loggé, pas de spam.
 */
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

let warned = false;
let limiter: Ratelimit | null = null;

function getLimiter(): Ratelimit | null {
  if (limiter) return limiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (!warned) {
      console.warn(
        "[rate-limit] UPSTASH_REDIS_REST_URL/TOKEN absents — endpoints non rate-limités (dev/provisioning en attente)."
      );
      warned = true;
    }
    return null;
  }
  limiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(20, "1 m"),
    analytics: false,
    prefix: "arogya",
  });
  return limiter;
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
}

/** identifier = userId ou IP. Retourne success=true si Upstash non configuré. */
export async function checkRateLimit(identifier: string): Promise<RateLimitResult> {
  const l = getLimiter();
  if (!l) return { success: true, remaining: 999 };
  const { success, remaining } = await l.limit(identifier);
  return { success, remaining };
}
