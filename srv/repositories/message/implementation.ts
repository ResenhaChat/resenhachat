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


    public async updateText(Id: string, Text: string | null, EditedAt: string, MentionsAll: boolean): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ Text, EditedAt, MentionsAll }).where({ ID: Id }));

    }


    public async markDeleted(Id: string, DeletedAt: string): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ DeletedAt, Text: null, MentionsAll: false, PinnedAt: null, PinnedBy_ID: null, LinkPreview_ID: null }).where({ ID: Id }));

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
                .columns('ID', 'Conversation_ID', 'Sender_ID', 'Kind', 'IsViewOnce', 'MentionsAll', 'DeletedAt', 'createdAt')
                .where({ ID: { in: Ids } })
        );

        return this.mapResult(oRows);

    }


    /** Mensagens da conversa que vêm antes desta na ordem createdAt desc, ID desc (empate de createdAt desempata pelo ID). */
    public async countNewerThan(ConversationId: string, CreatedAt: string, MessageId: string): Promise<number> {

        const oRows: { Total: number }[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('count(*) as Total')
                .where(
                    'Conversation_ID =', ConversationId,
                    'and (createdAt >', CreatedAt,
                    'or (createdAt =', CreatedAt,
                    'and ID >', MessageId,
                    '))'
                )
        );

        return Number(oRows[0]?.Total ?? 0);

    }


    public async setPin(Id: string, PinnedAt: string | null, PinnedById: string | null): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ PinnedAt, PinnedBy_ID: PinnedById }).where({ ID: Id }));

    }


    public async countPinned(ConversationId: string): Promise<number> {

        const oRows: { Total: number }[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('count(*) as Total')
                .where('Conversation_ID =', ConversationId, 'and PinnedAt is not null')
        );

        return Number(oRows[0]?.Total ?? 0);

    }


    public async setLinkPreview(Id: string, PreviewId: string | null): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ LinkPreview_ID: PreviewId }).where({ ID: Id }));

    }


    public async setLinkPreviewDisabled(Id: string, Disabled: boolean): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ LinkPreviewDisabled: Disabled }).where({ ID: Id }));

    }


    protected entityName(): string {

        return 'Messages';

    }


    protected mapResult(Rows: unknown[]): MessageModel[] {

        return MessageModel.mapModel(Rows as Messages);

    }

}
