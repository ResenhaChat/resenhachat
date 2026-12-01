import { Message } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { MessageReceiptsInput, ReceiptService } from '@/services/receipt';
import { ReceiptController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class ReceiptControllerImplementation extends BaseControllerImplementation<Message> implements ReceiptController {

    constructor(protected readonly Service: ReceiptService) {

        super();

    }


    public async messageReceipts(UserId: string, Input: MessageReceiptsInput): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.messageReceipts(UserId, Input), 200);

    }

}
