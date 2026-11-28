import { Request } from '@sap/cds';
import { MessageModel } from '@/models/message';
import { BaseControllerResponse } from '@/controllers/base';
import { ViewOnceService } from '@/services/view-once';
import { ViewOnceController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class ViewOnceControllerImplementation extends BaseControllerImplementation<MessageModel> implements ViewOnceController {

    constructor(protected readonly Service: ViewOnceService) {

        super();

    }


    public async openStream(UserId: string, AttachmentId: string, MessageId: string, Property: string, Download: boolean, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.openStream(UserId, AttachmentId, MessageId, Property, Download, Request), 200);

    }

}
