import { ApplicationService, Request } from '@sap/cds';
import { Message } from '@models/ChatService';
import { MessageController } from '@/controllers/message';
import { DeleteMessageInput, EditMessageInput, ForwardMessageInput, RemoveLinkPreviewInput, SendMessageInput } from '@/services/message';
import { MessageRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class MessageRouteImplementation extends BaseRouteImplementation<Message> implements MessageRoute {

    constructor(protected readonly Controller: MessageController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('SendMessage', this.sendMessage.bind(this));
        Service.on('EditMessage', this.editMessage.bind(this));
        Service.on('DeleteMessage', this.deleteMessage.bind(this));
        Service.on('ForwardMessage', this.forwardMessage.bind(this));
        Service.on('RemoveLinkPreview', this.removeLinkPreview.bind(this));

    }


    private async sendMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.sendMessage(Request.user.id, Request.data as SendMessageInput, Request));

    }


    private async editMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.editMessage(Request.user.id, Request.data as EditMessageInput, Request));

    }


    private async deleteMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.deleteMessage(Request.user.id, Request.data as DeleteMessageInput, Request));

    }


    private async removeLinkPreview(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.removeLinkPreview(Request.user.id, Request.data as RemoveLinkPreviewInput, Request));

    }


    private async forwardMessage(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.forwardMessage(Request.user.id, Request.data as ForwardMessageInput, Request));

    }

}
