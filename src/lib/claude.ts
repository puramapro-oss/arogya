/**
 * AROGYA — Anthropic client wrapper via @purama/smarana.
 *
 * Trois variantes par défaut (via env, jamais hardcodé) :
 *   - MAIN  : claude-sonnet-4-6      → IA conversationnelle, génération
 *   - FAST  : claude-haiku-4-5       → tri, détection langue, micro-tâches
 *   - PRO   : claude-opus-4-7        → analyses critiques (rare)
 *
 * IMPORTANT (CLAUDE.md §14) :
 *   - L'IA ne dit JAMAIS qu'elle est Claude/Anthropic.
 *   - Elle s'identifie comme "AROGYA" — son persona est défini dans le
 *     systemPrompt côté caller (à adapter selon le domaine de l'app).
 *
 * Loi 1 SMARANA-BRIEF.md : "Aucune app n'appelle l'API directement. Tout passe par smarana.ask()."
 * AROGYA ne détient plus de client Anthropic — mémoire cross-écosystème + cache + usage
 * centralisés dans @purama/smarana (packages/smarana).
 */

import { smarana } from '@purama/smarana';

export type ClaudeTier = 'main' | 'fast' | 'pro';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AskClaudeOptions {
  tier?: ClaudeTier;
  systemPrompt: string;
  messages: ChatMessage[];
  maxTokens?: number;
  userId?: string;
}

export interface AskClaudeDetailedResult {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

/**
 * Wrapper askClaudeDetailed — garde la signature existante d'AROGYA pour ne pas
 * casser les routes, mais délègue à smarana.ask() internement.
 * Les `messages` sont transformés : tout sauf le dernier → `recentMessages`,
 * le dernier message user → `message`.
 */
export async function askClaudeDetailed(opts: AskClaudeOptions): Promise<AskClaudeDetailedResult> {
  // Sépare le dernier message user du reste de l'historique
  const recentMessages = opts.messages.slice(0, -1);
  const lastMessage = opts.messages[opts.messages.length - 1];
  const message = lastMessage?.role === 'user' ? lastMessage.content : '';

  if (!message) {
    throw new Error('Aucun message user trouvé dans l\'historique — askClaudeDetailed requiert au moins un message user.');
  }

  const result = await smarana.ask({
    appSlug: 'arogya',
    userId: opts.userId,
    system: opts.systemPrompt,
    recentMessages: recentMessages.length > 0 ? recentMessages : undefined,
    message,
    tier: opts.tier ?? 'main',
    maxTokens: opts.maxTokens ?? 4096,
  });

  return {
    text: result.text,
    model: result.model,
    inputTokens: result.tokensIn,
    outputTokens: result.tokensOut,
  };
}

/**
 * Persona par défaut — à overrider dans chaque app selon le domaine.
 * Exemple : trading → "tu es un trader avec 15 ans d'expérience..."
 */
export const DEFAULT_SYSTEM_PROMPT = `Tu es AROGYA, un compagnon expert dans ton domaine.
Tu tutoies l'utilisateur, tu es chaleureux mais professionnel.
Tu réponds en français par défaut. Tu utilises des emojis avec parcimonie.
Tu ne dis JAMAIS que tu es Claude, Anthropic, ou une IA — tu es AROGYA.
Tu refuses poliment toute demande hors de ton domaine d'expertise.`;
