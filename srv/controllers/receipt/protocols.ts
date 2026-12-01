import { Message } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { MessageReceiptsInput } from '@/services/receipt';

export interface ReceiptController extends BaseController<Message> {
    messageReceipts(UserId: string, Input: MessageReceiptsInput): Promise<BaseControllerResponse>;
}
