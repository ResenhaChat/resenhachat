import { GroupInviteModel } from '@/models/group-invite';
import { BaseRepository } from '../base';

export interface GroupInviteRepository extends BaseRepository<GroupInviteModel> {
    findByTokenHash(TokenHash: string): Promise<GroupInviteModel | null>;
    countActiveByConversationId(ConversationId: string, Now: string): Promise<number>;
    create(Invite: GroupInviteModel): Promise<void>;
    revoke(Id: string, RevokedAt: string): Promise<number>;
    incrementUse(Id: string, UsedAt: string, MaxUses: number): Promise<number>;
    decrementUse(Id: string): Promise<void>;
}
