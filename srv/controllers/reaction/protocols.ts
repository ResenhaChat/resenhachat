import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { SetReactionInput } from '@/services/reaction';

export interface ReactionController extends BaseController<Message> {
    setReaction(UserId: string, Input: SetReactionInput, Request: Request): Promise<BaseControllerResponse>;
}
