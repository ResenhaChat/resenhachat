import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, ValidationError } from '@/errors';
import { REACTION_LIMITS } from '@/constants/message-limits';

const VARIATION_SELECTOR = '️';

const ENCLOSING_KEYCAP = '⃣';

const PICTOGRAPH = '\\p{Extended_Pictographic}\\uFE0F?\\p{Emoji_Modifier}?';

const SINGLE_EMOJI_PATTERN = new RegExp(
    `^(?:\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F\\u20E3|${PICTOGRAPH}(?:\\u200D${PICTOGRAPH})*)$`, 'u'
);

export class ReactionEmoji {

    /** Vazio ou nulo significa remover a própria reação (devolve null). Devolve a forma canônica (com FE0F) para guardar. */
    public static parse(Value: unknown): Either<AbstractError, string | null> {

        const sRaw = typeof Value === 'string' ? Value.trim() : '';

        if (!sRaw) {
            return right(null);
        }

        if (this.startsWithBarePictograph(sRaw)) {
            return left(new ValidationError('error.invalidEmoji'));
        }

        const sCanonical = this.canonicalOf(sRaw);

        if (sCanonical.length > REACTION_LIMITS.maxEmojiLength || !SINGLE_EMOJI_PATTERN.test(sCanonical)) {
            return left(new ValidationError('error.invalidEmoji'));
        }

        return right(sCanonical);

    }


    /** Pictograma que não é emoji por padrão (©, ®, ™, ‼...) precisa do FE0F logo no início; sem ele é texto, não emoji. */
    private static startsWithBarePictograph(Value: string): boolean {

        const sFirst = [...Value][0];

        return /\p{Extended_Pictographic}/u.test(sFirst)
            && !/\p{Emoji_Presentation}/u.test(sFirst)
            && !Value.startsWith(`${sFirst}${VARIATION_SELECTOR}`);

    }


    private static canonicalOf(Value: string): string {

        return Value
            .replace(new RegExp(`([0-9#*])\\uFE0F?${ENCLOSING_KEYCAP}`, 'gu'), `$1${VARIATION_SELECTOR}${ENCLOSING_KEYCAP}`)
            .replace(/\p{Extended_Pictographic}(?!️|\p{Emoji_Modifier})/gu, (sChar) => (/\p{Emoji_Presentation}/u.test(sChar) ? sChar : `${sChar}${VARIATION_SELECTOR}`));

    }

}
