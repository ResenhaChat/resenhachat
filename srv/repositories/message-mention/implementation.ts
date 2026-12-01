import cds, { entity } from '@sap/cds';
import { ServiceLocator } from '@/infrastructure/ServiceLocator';
import { MentionTargets } from '@/models/mention-targets';
import { MessageMentionRepository } from './protocols';

type MentionedRow = { Message_ID: string };

export class MessageMentionRepositoryImplementation implements MessageMentionRepository {

    /** Mensagem nova: só grava, não há menções antigas para apagar. */
    public async createFor(MessageId: string, UserIds: MentionTargets['UserIds']): Promise<void> {

        if (!UserIds.length) {
            return;
        }

        await cds.run(INSERT.into(this.entity()).entries(UserIds.map((sUserId) => ({ Message_ID: MessageId, User_ID: sUserId }))));

    }


    /** Edição: troca o conjunto inteiro de menções da mensagem. */
    public async replaceFor(MessageId: string, UserIds: MentionTargets['UserIds']): Promise<void> {

        await this.deleteByMessageId(MessageId);
        await this.createFor(MessageId, UserIds);

    }


    public async deleteByMessageId(MessageId: string): Promise<void> {

        await cds.run(DELETE.from(this.entity()).where({ Message_ID: MessageId }));

    }


    public async findMentionedMessageIds(UserId: string, MessageIds: string[]): Promise<Set<string>> {

        if (!MessageIds.length) {
            return new Set<string>();
        }

        const oRows: MentionedRow[] = await cds.run(
            SELECT.from(this.entity()).columns('Message_ID').where({ User_ID: UserId, Message_ID: { in: MessageIds } })
        );

        return new Set<string>(oRows.map((oRow) => oRow.Message_ID));

    }


    private entity(): entity {

        return ServiceLocator.getEntity('MessageMentions');

    }

}
