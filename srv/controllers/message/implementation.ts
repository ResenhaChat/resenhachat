import { Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { DeleteMessageInput, EditMessageInput, ForwardMessageInput, MessageService, RemoveLinkPreviewInput, SendMessageInput } from '@/services/message';
import { MessageController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class MessageControllerImplementation extends BaseControllerImplementation<Message> implements MessageController {

    constructor(protected readonly Service: MessageService) {

        super();

    }


    public async sendMessage(UserId: string, Input: SendMessageInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.sendMessage(UserId, Input, Request), 201);

    }


    public async editMessage(UserId: string, Input: EditMessageInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.editMessage(UserId, Input, Request), 200);

    }


    public async deleteMessage(UserId: string, Input: DeleteMessageInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.deleteMessage(UserId, Input, Request), 200);

    }


    public async forwardMessage(UserId: string, Input: ForwardMessageInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.forwardMessage(UserId, Input, Request), 200);

    }


    public async removeLinkPreview(UserId: string, Input: RemoveLinkPreviewInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.removeLinkPreview(UserId, Input, Request), 200);

    }

}
