import { Message } from '@models/ChatService';
import { Either } from '@sweet-monads/either';
import { AbstractError } from '@/errors';
import { BaseService } from '../base';

export type MessageOffsetInput = {
    Message_ID?: string;
};

export interface SearchService extends BaseService<Message> {
    messageOffset(UserId: string, Input: MessageOffsetInput): Promise<Either<AbstractError, number>>;
    checkMessageQuery(Query: unknown): Either<AbstractError, boolean>;
}
