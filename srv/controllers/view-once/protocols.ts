import { Request } from '@sap/cds';
import { MessageModel } from '@/models/message';
import { BaseController, BaseControllerResponse } from '@/controllers/base';

export interface ViewOnceController extends BaseController<MessageModel> {
    openStream(UserId: string, AttachmentId: string, MessageId: string, Property: string, Download: boolean, Request: Request): Promise<BaseControllerResponse>;
}
