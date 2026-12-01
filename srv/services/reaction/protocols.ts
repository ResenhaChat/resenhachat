import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError } from '@/errors';
import { BaseService } from '../base';

export type SetReactionInput = {
    Message_ID?: string;
    Emoji?: string | null;
};

export interface ReactionService extends BaseService<Message> {
    setReaction(UserId: string, Input: SetReactionInput, Request: Request): Promise<Either<AbstractError, Message>>;
}
