import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { DeleteMessageInput, EditMessageInput, ForwardMessageInput, RemoveLinkPreviewInput, SendMessageInput } from '@/services/message';

export interface MessageController extends BaseController<Message> {
    sendMessage(UserId: string, Input: SendMessageInput, Request: Request): Promise<BaseControllerResponse>;
    editMessage(UserId: string, Input: EditMessageInput, Request: Request): Promise<BaseControllerResponse>;
    deleteMessage(UserId: string, Input: DeleteMessageInput, Request: Request): Promise<BaseControllerResponse>;
    forwardMessage(UserId: string, Input: ForwardMessageInput, Request: Request): Promise<BaseControllerResponse>;
    removeLinkPreview(UserId: string, Input: RemoveLinkPreviewInput, Request: Request): Promise<BaseControllerResponse>;
}
