import cds from '@sap/cds';
import { MessageReactions } from '@models/apps/dflc/resenha/entities';
import { MessageReactionModel } from '@/models/message-reaction';
import { UniqueViolation } from '@/infrastructure/UniqueViolation';
import { MessageReactionRepository } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

export class MessageReactionRepositoryImplementation extends BaseRepositoryImplementation<MessageReactionModel> implements MessageReactionRepository {

    public async findByUserAndMessages(UserId: string, MessageIds: string[]): Promise<MessageReactionModel[]> {

        if (!MessageIds.length) {
            return [];
        }

        const oRows = await cds.run(SELECT.from(this.getEntity()).where({ User_ID: UserId, Message_ID: { in: MessageIds } }));

        return this.mapResult(oRows);

    }


    /** Troca o emoji da reação do usuário; true só se algo mudou (sem mudança não há evento). */
    public async upsert(Reaction: MessageReactionModel): Promise<boolean> {

        const iUpdated: number = await cds.run(
            UPDATE(this.getEntity())
                .set({ Emoji: Reaction.Emoji })
                .where({ Message_ID: Reaction.MessageId, User_ID: Reaction.UserId, Emoji: { '!=': Reaction.Emoji } })
        );

        if (iUpdated > 0) {
            return true;
        }

        return this.insertIfAbsent(Reaction);

    }


    public async remove(MessageId: string, UserId: string): Promise<boolean> {

        const iDeleted: number = await cds.run(DELETE.from(this.getEntity()).where({ Message_ID: MessageId, User_ID: UserId }));

        return iDeleted > 0;

    }


    public async deleteByMessageId(MessageId: string): Promise<void> {

        await cds.run(DELETE.from(this.getEntity()).where({ Message_ID: MessageId }));

    }


    private async insertIfAbsent(Reaction: MessageReactionModel): Promise<boolean> {

        try {

            await cds.run(INSERT.into(this.getEntity()).entries(Reaction.toEntityObject()));

            return true;

        } catch (oError) {

            if (UniqueViolation.isError(oError)) {
                return false;
            }

            throw oError;

        }

    }


    protected entityName(): string {

        return 'MessageReactions';

    }


    protected mapResult(Rows: unknown[]): MessageReactionModel[] {

        return MessageReactionModel.mapModel(Rows as MessageReactions);

    }

}
