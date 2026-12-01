export const MESSAGE_LIMITS = {
    maxTextLength: 4000
} as const;

export const EDIT_WINDOW_MINUTES = 15;

export const FORWARD_LIMITS = {
    maxTargets: 5,
    maxPerMinute: 10
} as const;

export const REACTION_LIMITS = {
    maxEmojiLength: 16,
    maxPerMinute: 60
} as const;

export const PIN_LIMITS = {
    maxPinned: 3
} as const;
