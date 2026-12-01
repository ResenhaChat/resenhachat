import cds, { ApplicationService, Request } from '@sap/cds';
import { Conversation, Member, Message, PublicChannel } from '@models/ChatService';
import { ListingController } from '@/controllers/listing';
import { ListingRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class ListingRouteImplementation extends BaseRouteImplementation<Conversation> implements ListingRoute {

    constructor(protected readonly Controller: ListingController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.after('READ', Service.entities.Conversations, this.applyConversations.bind(this));
        Service.after('READ', Service.entities.Members, this.applyMembers.bind(this));
        Service.after('READ', Service.entities.PublicChannels, this.applyChannels.bind(this));
        Service.after('READ', Service.entities.Messages, this.translateMessages.bind(this));
        Service.after('READ', Service.entities.Messages, this.applyMessageStates.bind(this));

    }


    private async applyConversations(Rows: unknown, Request: Request): Promise<void> {

        const oRows = Rows as Conversation | Conversation[] | undefined;

        await this.Controller.applyConversations(Request.user.id, oRows);
        await this.Controller.translateLastMessages(Request.locale, oRows);

    }


    private async applyMembers(Rows: unknown, Request: Request): Promise<void> {

        const oRows = Rows as Member | Member[] | undefined;

        await this.Controller.applyMembers(Request.user.id, oRows);
        await this.Controller.translateMemberLastMessages(Request.locale, oRows);

    }


    private async applyChannels(Rows: unknown, Request: Request): Promise<void> {

        await this.Controller.applyChannels(Request.user.id, Rows as PublicChannel | PublicChannel[] | undefined);

    }


    private async translateMessages(Rows: unknown, Request: Request): Promise<void> {

        await this.Controller.translateMessages(Request.locale, Rows as Message | Message[] | undefined);

    }


    private async applyMessageStates(Rows: unknown, Request: Request): Promise<void> {

        await this.Controller.applyMessageStates(Request.user.id, Rows as Message | Message[] | undefined, this.requestsColumn('ConversationTitle'));

    }


    /** Virtual caro só é calculado quando o $select da requisição pede a coluna ou quando não há $select (a lista da conversa não paga a mais). */
    private requestsColumn(Name: string): boolean {

        const sSelect = (cds.context?.http?.req as { query?: Record<string, unknown> } | undefined)?.query?.['$select'];

        if (typeof sSelect !== 'string') {
            return true;
        }

        return sSelect.split(',').map((sColumn) => sColumn.trim()).some((sColumn) => sColumn === Name || sColumn === '*');

    }

}
