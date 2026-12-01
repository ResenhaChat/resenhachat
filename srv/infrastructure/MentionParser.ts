import { MENTION_ALL_TOKENS, MENTION_LIMITS } from '@/constants/mentions';

/** Mesma faixa de caracteres do Username; não vale depois de letra, número, barra (URL) ou @, nem colado em letra depois do nome. */
const MENTION_PATTERN = /(?<![\p{L}\p{N}_@/])@([a-z0-9_.]{3,30})(?![\p{L}\p{N}_])/giu;

const TRAILING_DOTS_PATTERN = /\.+$/;

export type MentionTokens = {
    Usernames: string[];
    All: boolean;
};

export class MentionParser {

    public static parse(Text: string): MentionTokens {

        const aTokens = [...Text.toLowerCase().matchAll(MENTION_PATTERN)]
            .slice(0, MENTION_LIMITS.maxParsedTokens)
            .map((oMatch) => oMatch[1].replace(TRAILING_DOTS_PATTERN, ''));
        const aNames = aTokens.filter((sToken) => sToken.length >= MENTION_LIMITS.minUsernameLength && !MENTION_ALL_TOKENS.includes(sToken));

        return {
            Usernames: [...new Set(aNames)],
            All: aTokens.some((sToken) => MENTION_ALL_TOKENS.includes(sToken))
        };

    }

}
