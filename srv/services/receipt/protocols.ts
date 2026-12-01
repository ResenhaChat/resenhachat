import { Message } from '@models/ChatService';
import { MessageReceiptsResult } from '@models/apps/dflc/resenha/entities';
import { Either } from '@sweet-monads/either';
import { AbstractError } from '@/errors';
import { MessageModel } from '@/models/message';
import { BaseService } from '../base';
import { ReceiptStatus } from './rules';

export type MessageReceiptsInput = {
    Message_ID?: string;
};

export interface ReceiptService extends BaseService<Message> {
    statusesOf(UserId: string, Messages: MessageModel[]): Promise<Map<string, ReceiptStatus>>;
    notifyDelivered(Message: MessageModel): Promise<void>;
    deliverOnConnect(UserId: string): Promise<void>;
    messageReceipts(UserId: string, Input: MessageReceiptsInput): Promise<Either<AbstractError, MessageReceiptsResult>>;
}
