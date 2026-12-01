import cds from '@sap/cds';
import { Messages } from '@models/apps/dflc/resenha/entities';
import { MessageModel } from '@/models/message';
import { MessageRepository } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

export class MessageRepositoryImplementation extends BaseRepositoryImplementation<MessageModel> implements MessageRepository {

    public async create(Message: MessageModel): Promise<void> {

        await cds.run(INSERT.into(this.getEntity()).entries(Message.toEntityObject()));

    }


    public async createMany(Batch: MessageModel[]): Promise<void> {

        if (!Batch.length) {
            return;
        }

        await cds.run(INSERT.into(this.getEntity()).entries(Batch.map((oMessage) => oMessage.toEntityObject())));

    }


    public async updateText(Id: string, Text: string | null, EditedAt: string): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ Text, EditedAt }).where({ ID: Id }));

    }


    public async markDeleted(Id: string, DeletedAt: string): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ DeletedAt, Text: null }).where({ ID: Id }));

    }


    /** Remetentes (exceto ExcludeUserId) de mensagens visíveis enviadas depois de Since: quem deve ser avisado da entrega. */
    public async findSenderIdsSince(ConversationId: string, Since: string, ExcludeUserId: string): Promise<string[]> {

        const oRows: { Sender_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('Sender_ID')
                .where({ Conversation_ID: ConversationId, createdAt: { '>': Since }, Sender_ID: { '!=': ExcludeUserId }, Kind: { '!=': 'System' }, DeletedAt: null })
        );

        return [...new Set(oRows.map((oRow) => oRow.Sender_ID))];

    }


    public async findAccessStates(Ids: string[]): Promise<MessageModel[]> {

        if (!Ids.length) {
            return [];
        }

        const oRows = await cds.run(
            SELECT.from(this.getEntity())
                .columns('ID', 'Conversation_ID', 'Sender_ID', 'Kind', 'IsViewOnce', 'DeletedAt', 'createdAt')
                .where({ ID: { in: Ids } })
        );

        return this.mapResult(oRows);

    }


    protected entityName(): string {

        return 'Messages';

    }


    protected mapResult(Rows: unknown[]): MessageModel[] {

        return MessageModel.mapModel(Rows as Messages);

    }

}
