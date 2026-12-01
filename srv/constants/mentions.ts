export const MENTION_LIMITS = {
    maxPerMessage: 20,
    maxParsedTokens: 100,
    minUsernameLength: 3
} as const;

export const MENTION_ALL_TOKENS: readonly string[] = ['todos', 'all'];

/** Um @todos a cada intervalo por conversa; depois disso o token vira texto comum, sem erro. */
export const MENTION_ALL_COOLDOWN_MS = 5 * 60 * 1000;
