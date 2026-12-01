import cds, { Query } from '@sap/cds';
import { ConversationMembers } from '@models/apps/dflc/resenha/entities';
import { ConversationMemberModel } from '@/models/conversation-member';
import { UniqueViolation } from '@/infrastructure/UniqueViolation';
import { ServiceLocator } from '@/infrastructure/ServiceLocator';
import { ConversationMemberRepository, PendingDelivery } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

type ConversationCount = { Conversation_ID: string; Total: number };
type ConversationRole = { Conversation_ID: string; Role: string };
type ConversationPeer = { Conversation_ID: string; User_ID: string };
type ConversationDelivery = { User_ID: string };
type PendingRow = { ConversationId: string; LastDeliveredAt: string | null; JoinedAt: string };
type UsernameRow = { Username: string; User_ID: string };

type JoinableSelect = {
    join(Target: string): JoinableSelect;
    on(Condition: string): JoinableSelect;
    columns(...Columns: string[]): JoinableSelect;
    where(...Conditions: unknown[]): JoinableSelect;
    groupBy(...Columns: string[]): JoinableSelect;
};

export class ConversationMemberRepositoryImplementation extends BaseRepositoryImplementation<ConversationMemberModel> implements ConversationMemberRepository {

    public async findMembership(ConversationId: string, UserId: string): Promise<ConversationMemberModel | null> {

        const oRows = await cds.run(
            SELECT.from(this.getEntity()).where({ Conversation_ID: ConversationId, User_ID: UserId })
        );

        return this.mapResult(oRows)[0] ?? null;

    }


    public async findByConversationIds(ConversationIds: string[]): Promise<ConversationMemberModel[]> {

        if (!ConversationIds.length) {
            return [];
        }

        const oRows = await cds.run(SELECT.from(this.getEntity()).where({ Conversation_ID: { in: ConversationIds } }));

        return this.mapResult(oRows);

    }


    /** Só as colunas que a entrega e os recibos usam. */
    public async findReceiptRows(ConversationIds: string[]): Promise<ConversationMemberModel[]> {

        if (!ConversationIds.length) {
            return [];
        }

        const oRows = await cds.run(
            SELECT.from(this.getEntity())
                .columns('Conversation_ID', 'User_ID', 'JoinedAt', 'LastReadAt', 'LastDeliveredAt')
                .where({ Conversation_ID: { in: ConversationIds } })
        );

        return this.mapResult(oRows);

    }


    public async countByConversationIds(ConversationIds: string[]): Promise<Map<string, number>> {

        const oCounts = new Map<string, number>();

        if (!ConversationIds.length) {
            return oCounts;
        }

        const oRows: ConversationCount[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('Conversation_ID', 'count(*) as Total')
                .where({ Conversation_ID: { in: ConversationIds } })
                .groupBy('Conversation_ID')
        );

        oRows.forEach((oRow) => oCounts.set(oRow.Conversation_ID, Number(oRow.Total)));

        return oCounts;

    }


    public async findRoles(UserId: string, ConversationIds: string[]): Promise<Map<string, string>> {

        if (!ConversationIds.length) {
            return new Map<string, string>();
        }

        const oRows: ConversationRole[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('Conversation_ID', 'Role')
                .where({ User_ID: UserId, Conversation_ID: { in: ConversationIds } })
        );

        return new Map<string, string>(oRows.map((oRow): [string, string] => [oRow.Conversation_ID, oRow.Role]));

    }


    public async findDirectPeers(UserId: string, ConversationIds: string[]): Promise<Map<string, string>> {

        if (!ConversationIds.length) {
            return new Map<string, string>();
        }

        const oRows: ConversationPeer[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('Conversation_ID', 'User_ID')
                .where({ Conversation_ID: { in: ConversationIds }, User_ID: { '!=': UserId } })
        );

        return new Map<string, string>(oRows.map((oRow): [string, string] => [oRow.Conversation_ID, oRow.User_ID]));

    }


    /** Membros atuais com esses usernames (join com Users): username em minúsculas → User_ID. */
    public async findMemberIdsByUsernames(ConversationId: string, Usernames: string[]): Promise<Map<string, string>> {

        const oMap = new Map<string, string>();

        if (!Usernames.length) {
            return oMap;
        }

        const sMembers = ServiceLocator.getEntity('ConversationMembers').name;
        const sUsers = ServiceLocator.getEntity('Users').name;
        const oQuery = (SELECT.from(`${sMembers} as cm`) as unknown as JoinableSelect)
            .join(`${sUsers} as u`)
            .on('u.ID = cm.User_ID')
            .columns('u.Username as Username', 'cm.User_ID as User_ID')
            .where('cm.Conversation_ID =', ConversationId, 'and u.Username in', Usernames);
        const oRows: UsernameRow[] = await cds.run(oQuery as unknown as Query);

        oRows.forEach((oRow) => oMap.set(oRow.Username, oRow.User_ID));

        return oMap;

    }


    public async findUserIds(ConversationId: string): Promise<string[]> {

        const oRows: { User_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity()).columns('User_ID').where({ Conversation_ID: ConversationId })
        );

        return oRows.map((oRow) => oRow.User_ID);

    }


    public async findRecipientIds(ConversationId: string, SentAt: string, SenderId: string): Promise<string[]> {

        const oRows: { User_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity()).columns('User_ID').where({
                Conversation_ID: ConversationId,
                User_ID: { '!=': SenderId },
                JoinedAt: { '<=': SentAt }
            })
        );

        return oRows.map((oRow) => oRow.User_ID);

    }


    public async findMutedUserIds(ConversationId: string, Now: string): Promise<string[]> {

        const oRows: { User_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity()).columns('User_ID').where({ Conversation_ID: ConversationId }).and({ MutedUntil: { '>': Now } })
        );

        return oRows.map((oRow) => oRow.User_ID);

    }


    /** Conversas do usuário com mensagem visível de outra pessoa depois da última entrega (ou da entrada). Join + group = exists. */
    public async findPendingDeliveries(UserId: string): Promise<PendingDelivery[]> {

        const sMessages = ServiceLocator.getEntity('Messages').name;
        const sMembers = ServiceLocator.getEntity('ConversationMembers').name;
        const oQuery = (SELECT.from(`${sMembers} as cm`) as unknown as JoinableSelect)
            .join(`${sMessages} as m`)
            .on('cm.Conversation_ID = m.Conversation_ID')
            .columns('cm.Conversation_ID as ConversationId', 'cm.LastDeliveredAt as LastDeliveredAt', 'cm.JoinedAt as JoinedAt')
            .where(
                'cm.User_ID =', UserId,
                'and m.Sender_ID <>', UserId,
                "and m.Kind <> 'System' and m.DeletedAt is null and m.createdAt > coalesce(cm.LastDeliveredAt, cm.JoinedAt)"
            )
            .groupBy('cm.Conversation_ID', 'cm.LastDeliveredAt', 'cm.JoinedAt');
        const oRows: PendingRow[] = await cds.run(oQuery as unknown as Query);

        return oRows.map((oRow) => ({ ConversationId: oRow.ConversationId, Since: oRow.LastDeliveredAt ?? oRow.JoinedAt }));

    }


    public async create(Member: ConversationMemberModel): Promise<void> {

        await cds.run(INSERT.into(this.getEntity()).entries(Member.toEntityObject()));

    }


    public async createMany(Members: ConversationMemberModel[]): Promise<void> {

        if (!Members.length) {
            return;
        }

        await cds.run(INSERT.into(this.getEntity()).entries(Members.map((oMember) => oMember.toEntityObject())));

    }


    public async addMissing(Members: ConversationMemberModel[]): Promise<ConversationMemberModel[]> {

        const aAdded: ConversationMemberModel[] = [];

        for (const oMember of Members) {

            try {

                await this.create(oMember);

                aAdded.push(oMember);

            } catch (oError) {

                if (!UniqueViolation.isError(oError)) {
                    throw oError;
                }

            }

        }

        return aAdded;

    }


    public async remove(ConversationId: string, UserId: string): Promise<void> {

        await cds.run(DELETE.from(this.getEntity()).where({ Conversation_ID: ConversationId, User_ID: UserId }));

    }


    public async setRole(ConversationId: string, UserId: string, Role: string): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set({ Role }).where({ Conversation_ID: ConversationId, User_ID: UserId }));

    }


    /** Monotônico no próprio UPDATE: a leitura nunca recua. */
    public async markRead(ConversationId: string, UserId: string, ReadAt: string): Promise<void> {

        await cds.run(
            UPDATE(this.getEntity()).set({ LastReadAt: ReadAt }).where(
                'Conversation_ID =', ConversationId,
                'and User_ID =', UserId,
                'and (LastReadAt is null or LastReadAt <', ReadAt, ')'
            )
        );

    }


    /** Monotônico no UPDATE; devolve os User_ID cuja entrega avançou até DeliveredAt. */
    public async markDelivered(ConversationId: string, UserIds: string[], DeliveredAt: string): Promise<string[]> {

        if (!UserIds.length) {
            return [];
        }

        await cds.run(
            UPDATE(this.getEntity()).set({ LastDeliveredAt: DeliveredAt })
                .where({ Conversation_ID: ConversationId, User_ID: { in: UserIds } })
                .and('(LastDeliveredAt is null or LastDeliveredAt <', DeliveredAt, ')')
        );

        const oRows: ConversationDelivery[] = await cds.run(
            SELECT.from(this.getEntity())
                .columns('User_ID')
                .where({ Conversation_ID: ConversationId, User_ID: { in: UserIds }, LastDeliveredAt: DeliveredAt })
        );

        return oRows.map((oRow) => oRow.User_ID);

    }


    /** Um UPDATE monotônico para todas as conversas pendentes do usuário. */
    public async markDeliveredInConversations(UserId: string, ConversationIds: string[], DeliveredAt: string): Promise<void> {

        if (!ConversationIds.length) {
            return;
        }

        await cds.run(
            UPDATE(this.getEntity()).set({ LastDeliveredAt: DeliveredAt })
                .where({ User_ID: UserId, Conversation_ID: { in: ConversationIds } })
                .and('(LastDeliveredAt is null or LastDeliveredAt <', DeliveredAt, ')')
        );

    }


    protected entityName(): string {

        return 'ConversationMembers';

    }


    protected mapResult(Rows: unknown[]): ConversationMemberModel[] {

        return ConversationMemberModel.mapModel(Rows as ConversationMembers);

    }

}
