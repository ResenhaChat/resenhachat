import { Message } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { MessageOffsetInput } from '@/services/search';

export interface SearchController extends BaseController<Message> {
    messageOffset(UserId: string, Input: MessageOffsetInput): Promise<BaseControllerResponse>;
    checkMessageQuery(Query: unknown): BaseControllerResponse;
}
