import { Message } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { MessageOffsetInput, SearchService } from '@/services/search';
import { SearchController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class SearchControllerImplementation extends BaseControllerImplementation<Message> implements SearchController {

    constructor(protected readonly Service: SearchService) {

        super();

    }


    public async messageOffset(UserId: string, Input: MessageOffsetInput): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.messageOffset(UserId, Input), 200);

    }


    public checkMessageQuery(Query: unknown): BaseControllerResponse {

        return this.respond(this.Service.checkMessageQuery(Query), 200);

    }

}
