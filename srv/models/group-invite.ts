import { GroupInvite, GroupInvites } from '@models/apps/dflc/resenha/entities';
import { BaseModel } from './base';

export type GroupInviteProperties = {
    Id: string;
    ConversationId: string;
    TokenHash: string;
    ExpiresAt: string;
    MaxUses: number;
    UseCount: number;
    RevokedAt?: string;
    LastUsedAt?: string;
    CreatedAt?: string;
};

export class GroupInviteModel extends BaseModel {

    constructor(private readonly properties: GroupInviteProperties) { super(); }

    public static with(properties: GroupInviteProperties): GroupInviteModel {
        return new GroupInviteModel(properties);
    }

    public static mapModel(Invites: GroupInvites): GroupInviteModel[] {

        return Invites.map((Invite: GroupInvite) => GroupInviteModel.with({
            Id: Invite.ID as string,
            ConversationId: Invite.Conversation_ID as string,
            TokenHash: Invite.TokenHash as string,
            ExpiresAt: Invite.ExpiresAt as string,
            MaxUses: Invite.MaxUses ?? 0,
            UseCount: Invite.UseCount ?? 0,
            RevokedAt: Invite.RevokedAt ?? undefined,
            LastUsedAt: Invite.LastUsedAt ?? undefined,
            CreatedAt: Invite.createdAt ?? undefined
        }));

    }

    public get Id() { return this.properties.Id; }

    public get ConversationId() { return this.properties.ConversationId; }

    public get TokenHash() { return this.properties.TokenHash; }

    public get ExpiresAt() { return this.properties.ExpiresAt; }

    public get MaxUses() { return this.properties.MaxUses; }

    public get UseCount() { return this.properties.UseCount; }

    public get RevokedAt() { return this.properties.RevokedAt; }

    public get LastUsedAt() { return this.properties.LastUsedAt; }

    public get CreatedAt() { return this.properties.CreatedAt; }

    public get IsRevoked() { return !!this.properties.RevokedAt; }

    public get IsExpired() { return new Date(this.properties.ExpiresAt).getTime() <= Date.now(); }

    public get IsExhausted() { return this.properties.MaxUses > 0 && this.properties.UseCount >= this.properties.MaxUses; }

    public get IsActive() { return !this.IsRevoked && !this.IsExpired && !this.IsExhausted; }

    public toEntityObject(): GroupInvite {

        return this.cleanEntity({
            ID: this.properties.Id,
            Conversation_ID: this.properties.ConversationId,
            TokenHash: this.properties.TokenHash,
            ExpiresAt: this.properties.ExpiresAt,
            MaxUses: this.properties.MaxUses,
            UseCount: this.properties.UseCount,
            RevokedAt: this.properties.RevokedAt,
            LastUsedAt: this.properties.LastUsedAt
        });

    }

}
