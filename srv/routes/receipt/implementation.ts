import { ApplicationService, Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { ReceiptController } from '@/controllers/receipt';
import { MessageReceiptsInput } from '@/services/receipt';
import { ReceiptRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class ReceiptRouteImplementation extends BaseRouteImplementation<Message> implements ReceiptRoute {

    constructor(protected readonly Controller: ReceiptController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('MessageReceipts', this.messageReceipts.bind(this));

    }


    private async messageReceipts(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.messageReceipts(Request.user.id, Request.data as MessageReceiptsInput));

    }

}
