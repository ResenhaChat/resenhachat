import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, ValidationError } from '@/errors';
import { MESSAGE_LIMITS } from '@/constants/message-limits';

const INVISIBLE_CONTROL_PATTERN = /[\u0000-\u0008\u000b-\u001f\u007f​]/g;

export class MessageText {

    public static normalize(Text?: unknown): string {

        return typeof Text === 'string' ? Text.replace(INVISIBLE_CONTROL_PATTERN, '').trim() : '';

    }


    public static check(Text: string, Required: boolean): Either<AbstractError, string> {

        if (Required && !Text) {
            return left(new ValidationError('error.messageTextRequired'));
        }

        if (Text.length > MESSAGE_LIMITS.maxTextLength) {
            return left(new ValidationError('error.messageTextTooLong', { max: MESSAGE_LIMITS.maxTextLength }));
        }

        return right(Text);

    }

}
