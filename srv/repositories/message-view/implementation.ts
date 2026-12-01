import cds from '@sap/cds';
import { MessageViews } from '@models/apps/dflc/resenha/entities';
import { MessageViewModel } from '@/models/message-view';
import { MessageViewRepository } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

export class MessageViewRepositoryImplementation extends BaseRepositoryImplementation<MessageViewModel> implements MessageViewRepository {

    public async create(View: MessageViewModel): Promise<void> {

        await cds.run(INSERT.into(this.getEntity()).entries(View.toEntityObject()));

    }


    public async exists(MessageId: string, UserId: string): Promise<boolean> {

        const oRow = await cds.run(SELECT.one.from(this.getEntity()).columns('ID').where({ Message_ID: MessageId, User_ID: UserId }));

        return !!oRow;

    }


    public async deleteByMessageId(MessageId: string): Promise<void> {

        await cds.run(DELETE.from(this.getEntity()).where({ Message_ID: MessageId }));

    }


    public async countByMessageId(MessageId: string): Promise<number> {

        const oRow: { Total: number } | undefined = await cds.run(
            SELECT.one.from(this.getEntity()).columns('count(*) as Total').where({ Message_ID: MessageId })
        );

        return Number(oRow?.Total ?? 0);

    }


    public async findByMessageIds(MessageIds: string[]): Promise<MessageViewModel[]> {

        if (!MessageIds.length) {
            return [];
        }

        const oRows = await cds.run(SELECT.from(this.getEntity()).columns('ID', 'Message_ID', 'User_ID').where({ Message_ID: { in: MessageIds } }));

        return this.mapResult(oRows);

    }


    protected entityName(): string {

        return 'MessageViews';

    }


    protected mapResult(Rows: unknown[]): MessageViewModel[] {

        return MessageViewModel.mapModel(Rows as MessageViews);

    }

}
