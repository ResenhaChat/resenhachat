import cds from '@sap/cds';
import { Messages } from '@models/apps/dflc/resenha/entities';
import { MessageModel } from '@/models/message';
import { MessageRepository, ViewOnceInfo } from './protocols';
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


    public async findViewOnceInfo(Ids: string[]): Promise<ViewOnceInfo[]> {

        if (!Ids.length) {
            return [];
        }

        const oRows: ViewOnceInfo[] = await cds.run(
            SELECT.from(this.getEntity()).columns('ID', 'Sender_ID').where({ ID: { in: Ids }, IsViewOnce: true })
        );

        return oRows;

    }


    protected entityName(): string {

        return 'Messages';

    }


    protected mapResult(Rows: unknown[]): MessageModel[] {

        return MessageModel.mapModel(Rows as Messages);

    }

}
