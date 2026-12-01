import { ApplicationService, Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { ReactionController } from '@/controllers/reaction';
import { SetReactionInput } from '@/services/reaction';
import { ReactionRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class ReactionRouteImplementation extends BaseRouteImplementation<Message> implements ReactionRoute {

    constructor(protected readonly Controller: ReactionController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('SetReaction', this.setReaction.bind(this));

    }


    private async setReaction(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.setReaction(Request.user.id, Request.data as SetReactionInput, Request));

    }

}
