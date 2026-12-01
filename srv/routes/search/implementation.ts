import { ApplicationService, Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { SearchController } from '@/controllers/search';
import { MessageOffsetInput } from '@/services/search';
import { SearchRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class SearchRouteImplementation extends BaseRouteImplementation<Message> implements SearchRoute {

    constructor(protected readonly Controller: SearchController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.before('READ', Service.entities.Messages, this.checkMessageQuery.bind(this));
        Service.on('MessageOffset', this.messageOffset.bind(this));

    }


    private checkMessageQuery(Request: Request): void {

        this.rejectOnError(Request, this.Controller.checkMessageQuery(Request.query));

    }


    private async messageOffset(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.messageOffset(Request.user.id, Request.data as MessageOffsetInput));

    }

}
