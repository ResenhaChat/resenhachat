import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError } from '@/errors';
import { BaseService } from '../base';

export type PinInput = {
    Message_ID?: string;
};

export interface PinService extends BaseService<Message> {
    pinMessage(UserId: string, Input: PinInput, Request: Request): Promise<Either<AbstractError, Message>>;
    unpinMessage(UserId: string, Input: PinInput, Request: Request): Promise<Either<AbstractError, Message>>;
}
