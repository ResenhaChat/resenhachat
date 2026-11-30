import cds from '@sap/cds';
import { GroupInvites } from '@models/apps/dflc/resenha/entities';
import { GroupInviteModel } from '@/models/group-invite';
import { GroupInviteRepository } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

export class GroupInviteRepositoryImplementation extends BaseRepositoryImplementation<GroupInviteModel> implements GroupInviteRepository {

    public async findByTokenHash(TokenHash: string): Promise<GroupInviteModel | null> {

        const oRows = await cds.run(
            SELECT.from(this.getEntity()).columns(...this.columns()).where({ TokenHash })
        );

        return this.mapResult(oRows)[0] ?? null;

    }


    public async countActiveByConversationId(ConversationId: string, Now: string): Promise<number> {

        const aRows: Array<{ MaxUses: number; UseCount: number }> = await cds.run(
            SELECT.from(this.getEntity())
                .columns('MaxUses', 'UseCount')
                .where({ Conversation_ID: ConversationId, RevokedAt: null, ExpiresAt: { '>': Now } })
        );

        return aRows.filter((oRow) => Number(oRow.MaxUses) === 0 || Number(oRow.UseCount) < Number(oRow.MaxUses)).length;

    }


    public async create(Invite: GroupInviteModel): Promise<void> {

        await cds.run(INSERT.into(this.getEntity()).entries(Invite.toEntityObject()));

    }


    public async revoke(Id: string, RevokedAt: string): Promise<number> {

        const iAffected: number = await cds.run(
            UPDATE(this.getEntity()).set({ RevokedAt }).where('ID =', Id, 'and RevokedAt is null')
        );

        return iAffected;

    }


    public async incrementUse(Id: string, UsedAt: string, MaxUses: number): Promise<number> {

        const oQuery = UPDATE(this.getEntity())
            .set({ UseCount: { '+=': 1 }, LastUsedAt: UsedAt })
            .where({ ID: Id, RevokedAt: null, ExpiresAt: { '>': UsedAt } });

        if (MaxUses > 0) {
            oQuery.and({ UseCount: { '<': MaxUses } });
        }

        const iAffected: number = await cds.run(oQuery);

        return iAffected;

    }


    public async decrementUse(Id: string): Promise<void> {

        await cds.run(
            UPDATE(this.getEntity())
                .set({ UseCount: { '-=': 1 } })
                .where({ ID: Id, UseCount: { '>': 0 } })
        );

    }


    protected columns(): string[] {

        return ['ID', 'Conversation_ID', 'TokenHash', 'ExpiresAt', 'MaxUses', 'UseCount', 'RevokedAt', 'LastUsedAt', 'createdAt'];

    }


    protected entityName(): string {

        return 'GroupInvites';

    }


    protected mapResult(Rows: unknown[]): GroupInviteModel[] {

        return GroupInviteModel.mapModel(Rows as GroupInvites);

    }

}
