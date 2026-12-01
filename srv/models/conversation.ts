import { Conversation, Conversations } from '@models/apps/dflc/resenha/entities';
import { GROUP_KINDS } from '@/constants/conversations';
import { AuditProperties, BaseModel } from './base';

export type ConversationProperties = AuditProperties & {
    Id: string;
    Kind: string;
    Name?: string;
    Description?: string;
    IsPublic?: boolean;
    OnlyAdminsCanPost: boolean;
    DirectKey?: string;
    AvatarMimeType?: string;
    AvatarVersion?: number;
    LastMessageAt?: string;
    LastMessage?: string;
    LastMessageKey?: string;
    LastMessageArgs?: string;
};

export class ConversationModel extends BaseModel {

    constructor(private readonly properties: ConversationProperties) { super(); }

    public static with(properties: ConversationProperties): ConversationModel {
        return new ConversationModel(properties);
    }

    public static mapModel(Conversations: Conversations): ConversationModel[] {

        return Conversations.map((Conversation: Conversation) => ConversationModel.with({
            Id: Conversation.ID as string,
            Kind: Conversation.Kind as string,
            Name: Conversation.Name ?? undefined,
            Description: Conversation.Description ?? undefined,
            IsPublic: Conversation.IsPublic === true,
            OnlyAdminsCanPost: Conversation.OnlyAdminsCanPost === true,
            DirectKey: Conversation.DirectKey ?? undefined,
            AvatarMimeType: Conversation.AvatarMimeType ?? undefined,
            AvatarVersion: Conversation.AvatarVersion ?? 0,
            LastMessageAt: Conversation.LastMessageAt ?? undefined,
            LastMessage: Conversation.LastMessage ?? undefined,
            LastMessageKey: Conversation.LastMessageKey ?? undefined,
            LastMessageArgs: Conversation.LastMessageArgs ?? undefined,
            ...this.retrieveAudit(Conversation)
        }));

    }

    public get Id() { return this.properties.Id; }

    public get Kind() { return this.properties.Kind; }

    public get Name() { return this.properties.Name; }

    public get Description() { return this.properties.Description; }

    public get IsPublic() { return this.properties.IsPublic === true; }

    public get OnlyAdminsCanPost() { return this.properties.OnlyAdminsCanPost; }

    public get DirectKey() { return this.properties.DirectKey; }

    public get AvatarMimeType() { return this.properties.AvatarMimeType; }

    public get AvatarVersion(): number { return this.properties.AvatarVersion ?? 0; }

    public get LastMessageAt(): string | undefined { return this.properties.LastMessageAt; }

    public get LastMessageKey() { return this.properties.LastMessageKey; }

    public get LastMessageArgs() { return this.properties.LastMessageArgs; }

    public get IsDirect() { return this.properties.Kind === 'Direct'; }

    public get IsGeneral() { return this.properties.Kind === 'General'; }

    public get IsGroupOrChannel() { return GROUP_KINDS.includes(this.properties.Kind); }

    /** Dono e admins moderam (apagam mensagens de terceiros) só em grupos, canais e Geral. */
    public get IsModerated(): boolean { return this.IsGroupOrChannel || this.IsGeneral; }

    public get IsPublicChannel() { return this.properties.Kind === 'Channel' && this.IsPublic; }

    public toEntityObject(): Conversation {

        return this.cleanEntity({
            ID: this.properties.Id,
            Kind: this.properties.Kind as Conversation['Kind'],
            Name: this.properties.Name,
            Description: this.properties.Description,
            IsPublic: this.properties.IsPublic,
            OnlyAdminsCanPost: this.properties.OnlyAdminsCanPost,
            DirectKey: this.properties.DirectKey,
            LastMessageAt: this.properties.LastMessageAt,
            LastMessage: this.properties.LastMessage,
            ...this.auditEntityObject(this.properties)
        });

    }


    public toResponse(): Conversation {

        return this.cleanEntity({
            ID: this.properties.Id,
            Kind: this.properties.Kind as Conversation['Kind'],
            Name: this.properties.Name,
            Description: this.properties.Description,
            IsPublic: this.IsPublic,
            OnlyAdminsCanPost: this.properties.OnlyAdminsCanPost,
            LastMessageAt: this.properties.LastMessageAt,
            LastMessage: this.properties.LastMessage
        });

    }

}
