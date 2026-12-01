import { ApplicationService, Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { PinController } from '@/controllers/pin';
import { PinInput } from '@/services/pin';
import { PinRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class PinRouteImplementation extends BaseRouteImplementation<Message> implements PinRoute {

    constructor(protected readonly Controller: PinController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('PinMessage', this.pinMessage.bind(this));
        Service.on('UnpinMessage', this.unpinMessage.bind(this));

    }


    private async pinMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.pinMessage(Request.user.id, Request.data as PinInput, Request));

    }


    private async unpinMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.unpinMessage(Request.user.id, Request.data as PinInput, Request));

    }

}
