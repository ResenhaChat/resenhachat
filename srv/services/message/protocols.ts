import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError } from '@/errors';
import { BaseService } from '../base';

export type SendMessageInput = {
    Conversation_ID?: string;
    Text?: string;
    ReplyTo_ID?: string;
    Upload_ID?: string;
    IsViewOnce?: boolean;
    LinkPreview?: boolean;
};

export type EditMessageInput = {
    Message_ID?: string;
    Text?: string;
};

export type DeleteMessageInput = {
    Message_ID?: string;
};

export type RemoveLinkPreviewInput = {
    Message_ID?: string;
};

export type ForwardMessageInput = {
    Message_ID?: string;
    ConversationIds?: string[];
};

export interface MessageService extends BaseService<Message> {
    sendMessage(UserId: string, Input: SendMessageInput, Request: Request): Promise<Either<AbstractError, Message>>;
    editMessage(UserId: string, Input: EditMessageInput, Request: Request): Promise<Either<AbstractError, Message>>;
    deleteMessage(UserId: string, Input: DeleteMessageInput, Request: Request): Promise<Either<AbstractError, Message>>;
    forwardMessage(UserId: string, Input: ForwardMessageInput, Request: Request): Promise<Either<AbstractError, number>>;
    removeLinkPreview(UserId: string, Input: RemoveLinkPreviewInput, Request: Request): Promise<Either<AbstractError, Message>>;
}
