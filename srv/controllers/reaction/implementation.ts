import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { ReactionService, SetReactionInput } from '@/services/reaction';
import { ReactionController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class ReactionControllerImplementation extends BaseControllerImplementation<Message> implements ReactionController {

    constructor(protected readonly Service: ReactionService) {

        super();

    }


    public async setReaction(UserId: string, Input: SetReactionInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.setReaction(UserId, Input, Request), 200);

    }

}
