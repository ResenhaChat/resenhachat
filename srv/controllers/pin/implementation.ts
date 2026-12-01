import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { PinInput, PinService } from '@/services/pin';
import { PinController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class PinControllerImplementation extends BaseControllerImplementation<Message> implements PinController {

    constructor(protected readonly Service: PinService) {

        super();

    }


    public async pinMessage(UserId: string, Input: PinInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.pinMessage(UserId, Input, Request), 200);

    }


    public async unpinMessage(UserId: string, Input: PinInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.unpinMessage(UserId, Input, Request), 200);

    }

}
