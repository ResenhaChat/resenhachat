import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { PinInput } from '@/services/pin';

export interface PinController extends BaseController<Message> {
    pinMessage(UserId: string, Input: PinInput, Request: Request): Promise<BaseControllerResponse>;
    unpinMessage(UserId: string, Input: PinInput, Request: Request): Promise<BaseControllerResponse>;
}
