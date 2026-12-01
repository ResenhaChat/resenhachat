import { Message, Messages } from '@models/apps/dflc/resenha/entities';
import { EDIT_WINDOW_MINUTES } from '@/constants/message-limits';
import { MODERATOR_ROLES } from '@/constants/members';
import { AuditProperties, BaseModel } from './base';

const MINUTE_MILLIS = 60 * 1000;

const FRACTION_BEYOND_MILLIS_PATTERN = /(\.\d{3})\d+/;

export type MessageProperties = AuditProperties & {
    Id: string;
    ConversationId: string;
    SenderId?: string;
    Kind: string;
    Text?: string;
    ReplyToId?: string;
    IsViewOnce: boolean;
    IsForwarded?: boolean;
    MentionsAll?: boolean;
    EditedAt?: string;
    DeletedAt?: string;
    SystemKey?: string;
    SystemArgs?: string;
    PinnedAt?: string;
    PinnedById?: string;
    LinkPreviewId?: string;
    LinkPreviewDisabled?: boolean;
};

export class MessageModel extends BaseModel {

    constructor(private readonly properties: MessageProperties) { super(); }

    public static with(properties: MessageProperties): MessageModel {
        return new MessageModel(properties);
    }

    public static mapModel(Messages: Messages): MessageModel[] {

        return Messages.map((Message: Message) => MessageModel.with({
            Id: Message.ID as string,
            ConversationId: Message.Conversation_ID as string,
            SenderId: Message.Sender_ID ?? undefined,
            Kind: Message.Kind as string,
            Text: Message.Text ?? undefined,
            ReplyToId: Message.ReplyTo_ID ?? undefined,
            IsViewOnce: Message.IsViewOnce === true,
            IsForwarded: Message.IsForwarded === true,
            MentionsAll: Message.MentionsAll === true,
            EditedAt: Message.EditedAt ?? undefined,
            DeletedAt: Message.DeletedAt ?? undefined,
            SystemKey: Message.SystemKey ?? undefined,
            SystemArgs: Message.SystemArgs ?? undefined,
            PinnedAt: Message.PinnedAt ?? undefined,
            PinnedById: Message.PinnedBy_ID ?? undefined,
            LinkPreviewId: Message.LinkPreview_ID ?? undefined,
            LinkPreviewDisabled: Message.LinkPreviewDisabled === true,
            ...this.retrieveAudit(Message)
        }));

    }

    public get Id() { return this.properties.Id; }

    public get ConversationId() { return this.properties.ConversationId; }

    public get SenderId(): string | undefined { return this.properties.SenderId; }

    public get Kind() { return this.properties.Kind; }

    public get IsViewOnce() { return this.properties.IsViewOnce; }

    public get IsForwarded(): boolean { return this.properties.IsForwarded === true; }

    public get MentionsAll(): boolean { return this.properties.MentionsAll === true; }

    public get Text() { return this.properties.Text; }

    public get SystemKey(): string | undefined { return this.properties.SystemKey; }

    public get SystemArgs(): string | undefined { return this.properties.SystemArgs; }

    public get CreatedAt() { return this.properties.CreatedAt; }

    public get IsSystem(): boolean { return this.properties.Kind === 'System'; }

    public get IsDeleted(): boolean { return !!this.properties.DeletedAt; }

    public get IsLiveViewOnce(): boolean { return this.IsViewOnce && !this.IsDeleted; }

    public get IsPinned(): boolean { return !!this.properties.PinnedAt; }

    public get LinkPreviewId(): string | undefined { return this.properties.LinkPreviewId; }

    public get LinkPreviewDisabled(): boolean { return this.properties.LinkPreviewDisabled === true; }

    public get AllowsEdit(): boolean { return !this.IsSystem && this.properties.Kind !== 'Audio' && !this.IsViewOnce && !this.IsDeleted; }

    /** Só mensagem de usuário, visível e que não é view-once pode ser fixada. */
    public get AllowsPin(): boolean { return !this.IsSystem && !this.IsDeleted && !this.IsViewOnce; }

    public isSentBy(UserId: string): boolean {

        return this.SenderId === UserId;

    }


    public canBeDeletedBy(UserId: string, Role: string | null, Moderated: boolean): boolean {

        if (this.IsSystem || this.IsDeleted) {
            return false;
        }

        return this.isSentBy(UserId) || (Moderated && MODERATOR_ROLES.includes(Role ?? ''));

    }


    /** Fixar exige mensagem fixável e papel suficiente (em conversa moderada, só dono e admins). */
    public canBePinnedBy(Role: string | null, Moderated: boolean): boolean {

        return this.AllowsPin && this.canManagePinsBy(Role, Moderated);

    }


    public canManagePinsBy(Role: string | null, Moderated: boolean): boolean {

        return !Moderated || MODERATOR_ROLES.includes(Role ?? '');

    }


    public isWithinEditWindow(Now: number): boolean {

        const iCreatedAt = Date.parse((this.CreatedAt ?? '').replace(FRACTION_BEYOND_MILLIS_PATTERN, '$1'));

        return Now - iCreatedAt <= EDIT_WINDOW_MINUTES * MINUTE_MILLIS;

    }

    public toEntityObject(): Message {

        return this.cleanEntity({
            ID: this.properties.Id,
            Conversation_ID: this.properties.ConversationId,
            Sender_ID: this.properties.SenderId,
            Kind: this.properties.Kind as Message['Kind'],
            Text: this.properties.Text,
            ReplyTo_ID: this.properties.ReplyToId,
            IsViewOnce: this.properties.IsViewOnce,
            IsForwarded: this.properties.IsForwarded,
            MentionsAll: this.properties.MentionsAll,
            EditedAt: this.properties.EditedAt,
            DeletedAt: this.properties.DeletedAt,
            SystemKey: this.properties.SystemKey,
            SystemArgs: this.properties.SystemArgs,
            PinnedAt: this.properties.PinnedAt,
            PinnedBy_ID: this.properties.PinnedById,
            LinkPreview_ID: this.properties.LinkPreviewId,
            LinkPreviewDisabled: this.properties.LinkPreviewDisabled,
            ...this.auditEntityObject(this.properties)
        });

    }

}
