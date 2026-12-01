import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError, NotFoundError, PermissionDenied, TooManyRequestsError, ValidationError } from '@/errors';
import { LAST_MESSAGE_PREVIEW_LENGTH, SYSTEM_MESSAGE_LOCALE } from '@/constants/conversations';
import { EDIT_WINDOW_MINUTES, FORWARD_LIMITS } from '@/constants/message-limits';
import { Messages } from '@/infrastructure/Messages';
import { RateLimiter } from '@/infrastructure/RateLimiter';
import { MessageText } from '@/infrastructure/MessageText';
import { SystemText } from '@/infrastructure/SystemText';
import { AttachmentModel } from '@/models/attachment';
import { ConversationMemberModel } from '@/models/conversation-member';
import { MessageModel } from '@/models/message';
import { MentionTargets, NO_MENTIONS } from '@/models/mention-targets';
import { AttachmentRepository, AttachmentSource } from '@/repositories/attachment';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { ConversationRepository } from '@/repositories/conversation';
import { MessageRepository } from '@/repositories/message';
import { LinkUrl } from '@/infrastructure/LinkUrl';
import { LinkPreviewService, PreviewLookup } from '@/services/link-preview';
import { MessageReactionRepository } from '@/repositories/message-reaction';
import { MessageViewRepository } from '@/repositories/message-view';
import { RealtimeEvent } from '@/realtime/events';
import { RealtimeHub } from '@/realtime/hub';
import { AccessService } from '@/services/access';
import { MediaService } from '@/services/media';
import { MentionService } from '@/services/mention';
import { PushService } from '@/services/push';
import { ReceiptService } from '@/services/receipt';
import { DeleteMessageInput, EditMessageInput, ForwardMessageInput, MessageService, RemoveLinkPreviewInput, SendMessageInput } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type LastMessage = {
    Text: string;
    Key?: string;
    Args?: string;
};

type MessageDraft = {
    Id: string;
    ConversationId: string;
    SenderId: string;
    Kind: string;
    Text: string;
    ReplyToId?: string;
    IsViewOnce: boolean;
    IsForwarded: boolean;
    Mentions: MentionTargets;
    LinkPreviewId?: string | null;
    LinkPreviewDisabled?: boolean;
};

const TEXT_KIND = 'Text';

const DELETED_PREVIEW_KEY = 'preview.deleted';

export class MessageServiceImplementation extends BaseServiceImplementation<Message> implements MessageService {

    private readonly forwardLimiter = new RateLimiter(FORWARD_LIMITS.maxPerMinute, 1);

    constructor(
        private readonly Repository: MessageRepository,
        private readonly Conversations: ConversationRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub,
        private readonly Push: PushService,
        private readonly Media: MediaService,
        private readonly Access: AccessService,
        private readonly Attachments: AttachmentRepository,
        private readonly Views: MessageViewRepository,
        private readonly Reactions: MessageReactionRepository,
        private readonly Receipts: ReceiptService,
        private readonly Mentions: MentionService,
        private readonly LinkPreviews: LinkPreviewService
    ) {

        super();

    }


    public async sendMessage(UserId: string, Input: SendMessageInput, Request: Request): Promise<Either<AbstractError, Message>> {

        const oValidation = this.validate(Input);

        if (oValidation.isLeft()) {
            return left(oValidation.value);
        }

        return this.execute(async () => {

            const sConversationId = Input.Conversation_ID as string;
            const oPermission = await this.Access.requirePoster(sConversationId, UserId);

            if (oPermission.isLeft()) {
                return left(oPermission.value);
            }

            const oReply = await this.checkReplyTo(sConversationId, Input.ReplyTo_ID);

            if (oReply.isLeft()) {
                return left(oReply.value);
            }

            const oUpload = await this.uploadOf(UserId, Input);

            if (oUpload.isLeft()) {
                return left(oUpload.value);
            }

            if (Input.IsViewOnce && !oUpload.value?.AllowsViewOnce) {
                return left(new ValidationError('error.viewOnceNotAllowed'));
            }

            const sMessageId = this.generateUUID();
            const oMentions = await this.Mentions.resolve(sConversationId, UserId, MessageText.normalize(Input.Text), sMessageId);
            const oPreview = await this.previewOf(Input);
            const oDraft: MessageDraft = {
                ...this.draftOf(sMessageId, UserId, Input, oUpload.value, oMentions),
                LinkPreviewId: oPreview.PreviewId,
                LinkPreviewDisabled: Input.LinkPreview === false
            };
            const oMessage = await this.store(oDraft, oUpload.value);

            if (oUpload.value) {

                const oLinked = await this.Media.linkToMessage(oUpload.value.Id, oMessage.Id, oMessage.IsViewOnce);

                if (oLinked.isLeft()) {
                    return left(oLinked.value);
                }

            }

            await this.publishCreated(Request, oMessage, oMentions);

            if (oPreview.Pending) {
                this.LinkPreviews.refreshLater(Request, oMessage.Id, oDraft.Text, UserId);
            }

            return right(oMessage.toEntityObject() as Message);

        });

    }


    public async editMessage(UserId: string, Input: EditMessageInput, Request: Request): Promise<Either<AbstractError, Message>> {

        return this.execute(async () => {

            const oFound = await this.requireEditable(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const oMessage = oFound.value;
            const sText = MessageText.normalize(Input.Text);
            const oText = MessageText.check(sText, oMessage.Kind === TEXT_KIND);

            if (oText.isLeft()) {
                return left(oText.value);
            }

            if ((oMessage.Text ?? '') !== sText) {
                await this.applyEdit(oMessage, sText, Request);
            }

            const oSaved = await this.Repository.findById(oMessage.Id) as MessageModel;

            return right({ ...oSaved.toEntityObject(), CanEdit: true } as Message);

        });

    }


    public async deleteMessage(UserId: string, Input: DeleteMessageInput, Request: Request): Promise<Either<AbstractError, Message>> {

        return this.execute(async () => {

            const oFound = await this.Access.requireMemberMessage(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const { Message: oMessage, Actor: oActor } = oFound.value;

            if (oMessage.IsSystem) {
                return left(new ValidationError('error.deleteNotAllowed'));
            }

            if (oMessage.IsDeleted) {
                return right(await this.deletedView(oMessage.Id));
            }

            const oPermission = await this.requireDeletePermission(UserId, oMessage, oActor);

            if (oPermission.isLeft()) {
                return left(oPermission.value);
            }

            await this.applyDelete(oMessage, Request);

            return right(await this.deletedView(oMessage.Id));

        });

    }


    public async forwardMessage(UserId: string, Input: ForwardMessageInput, Request: Request): Promise<Either<AbstractError, number>> {

        if (!this.forwardLimiter.tryConsume(UserId)) {
            return left(new TooManyRequestsError('error.tooManyForwards'));
        }

        return this.execute(async () => {

            const oTargets = this.targetsOf(Input.ConversationIds);

            if (oTargets.isLeft()) {
                return left(oTargets.value);
            }

            const oSource = await this.requireForwardable(UserId, Input.Message_ID);

            if (oSource.isLeft()) {
                return left(oSource.value);
            }

            const oMedia = await this.mediaOf(oSource.value);

            if (oMedia.isLeft()) {
                return left(oMedia.value);
            }

            const oPosting = await this.requirePosters(UserId, oTargets.value);

            if (oPosting.isLeft()) {
                return left(oPosting.value);
            }

            const aForwarded: MessageModel[] = [];

            for (const sConversationId of oTargets.value) {
                aForwarded.push(await this.forwardTo(sConversationId, UserId, oSource.value, oMedia.value));
            }

            for (const oMessage of aForwarded) {
                await this.publishCreated(Request, oMessage, NO_MENTIONS);
                this.scheduleForwardedPreview(Request, UserId, oMessage, oSource.value);
            }

            return right(aForwarded.length);

        });

    }


    public async removeLinkPreview(UserId: string, Input: RemoveLinkPreviewInput, Request: Request): Promise<Either<AbstractError, Message>> {

        return this.execute(async () => {

            const oFound = await this.Access.requireMemberMessage(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const oMessage = oFound.value.Message;

            if (!oMessage.isSentBy(UserId)) {
                return left(new PermissionDenied('error.previewNotOwner'));
            }

            await this.Repository.setLinkPreview(oMessage.Id, null);
            await this.Repository.setLinkPreviewDisabled(oMessage.Id, true);
            await this.publishToMembers(Request, oMessage.ConversationId, {
                type: 'message.updated',
                payload: { ConversationId: oMessage.ConversationId, MessageId: oMessage.Id }
            });

            const oSaved = await this.Repository.findById(oMessage.Id);

            if (!oSaved) {
                return left(new NotFoundError('error.messageNotFound'));
            }

            return right(oSaved.toEntityObject() as Message);

        });

    }


    /** Cópia sem prévia (a origem não tinha ou ainda buscava) tenta a sua própria, salvo se a origem teve a prévia removida. */
    private scheduleForwardedPreview(Request: Request, UserId: string, Copy: MessageModel, Source: MessageModel): void {

        if (!Copy.LinkPreviewId && !Source.LinkPreviewDisabled) {
            this.LinkPreviews.refreshLater(Request, Copy.Id, Copy.Text ?? '', UserId);
        }

    }


    private validate(Input: SendMessageInput): Either<AbstractError, string> {

        if (this.isBlank(Input.Conversation_ID)) {
            return left(new ValidationError('error.conversationRequired'));
        }

        if (Input.IsViewOnce && !Input.Upload_ID) {
            return left(new ValidationError('error.viewOnceNotAllowed'));
        }

        const sText = MessageText.normalize(Input.Text);

        if (Input.IsViewOnce && sText) {
            return left(new ValidationError('error.viewOnceNoCaption'));
        }

        return MessageText.check(sText, !Input.Upload_ID);

    }


    private async checkReplyTo(ConversationId: string, ReplyToId?: string | null): Promise<Either<AbstractError, boolean>> {

        if (!ReplyToId) {
            return right(true);
        }

        const oReplied = await this.Repository.findById(ReplyToId);

        if (!oReplied || oReplied.ConversationId !== ConversationId || oReplied.IsSystem || oReplied.IsDeleted) {
            return left(new ValidationError('error.replyNotAllowed'));
        }

        return right(true);

    }


    private async requireEditable(UserId: string, MessageId?: string): Promise<Either<AbstractError, MessageModel>> {

        const oVisible = await this.findVisibleMessage(UserId, MessageId);

        if (oVisible.isLeft()) {
            return oVisible;
        }

        const oMessage = oVisible.value;

        if (!oMessage.isSentBy(UserId)) {
            return left(new PermissionDenied('error.editNotOwner'));
        }

        if (!oMessage.AllowsEdit) {
            return left(new ValidationError('error.editNotAllowed'));
        }

        if (!oMessage.isWithinEditWindow(Date.now())) {
            return left(new ValidationError('error.editExpired', { minutes: EDIT_WINDOW_MINUTES }));
        }

        return right(oMessage);

    }


    private async findVisibleMessage(UserId: string, MessageId?: string): Promise<Either<AbstractError, MessageModel>> {

        const oFound = await this.Access.requireMemberMessage(UserId, MessageId);

        if (oFound.isLeft()) {
            return left(oFound.value);
        }

        const oPoster = await this.Access.requirePoster(oFound.value.Message.ConversationId, UserId);

        if (oPoster.isLeft()) {
            return left(oPoster.value);
        }

        return right(oFound.value.Message);

    }


    /** Prévia da primeira URL: só recalcula quando a URL mudou (ou sumiu) e o autor não a removeu antes. */
    private async relinkPreview(Message: MessageModel, Text: string, Request: Request): Promise<void> {

        if (Message.LinkPreviewDisabled || LinkUrl.firstIn(Message.Text ?? '') === LinkUrl.firstIn(Text)) {
            return;
        }

        const oPreview = await this.LinkPreviews.lookupFor(Text);

        await this.Repository.setLinkPreview(Message.Id, oPreview.PreviewId);

        if (oPreview.Pending) {
            this.LinkPreviews.refreshLater(Request, Message.Id, Text, Message.SenderId ?? '');
        }

    }


    private async previewOf(Input: SendMessageInput): Promise<PreviewLookup> {

        if (Input.LinkPreview === false || Input.IsViewOnce) {
            return { PreviewId: null, Pending: false };
        }

        return this.LinkPreviews.lookupFor(MessageText.normalize(Input.Text));

    }


    private async applyEdit(Message: MessageModel, Text: string, Request: Request): Promise<void> {

        const oMentions = await this.Mentions.resolve(Message.ConversationId, Message.SenderId as string, Text, Message.Id);

        await this.Repository.updateText(Message.Id, Text || null, new Date().toISOString(), oMentions.All);
        await this.Mentions.replaceFor(Message.Id, oMentions);
        await this.refreshLastMessage(Message, Text);
        await this.relinkPreview(Message, Text, Request);
        await this.publishToMembers(Request, Message.ConversationId, {
            type: 'message.updated',
            payload: { ConversationId: Message.ConversationId, MessageId: Message.Id }
        });

    }


    private async refreshLastMessage(Message: MessageModel, Text: string): Promise<void> {

        if (!Message.CreatedAt) {
            return;
        }

        const oUpload = Message.Kind === TEXT_KIND ? null : await this.Attachments.findByMessageId(Message.Id);
        const oLast = this.lastMessageOf(Text, oUpload, false);

        await this.Conversations.updateLastMessagePreviewIf(Message.ConversationId, Message.CreatedAt, oLast.Text, oLast.Key, oLast.Args);

    }


    private async requireDeletePermission(UserId: string, Message: MessageModel, Actor: ConversationMemberModel): Promise<Either<AbstractError, boolean>> {

        const oConversation = await this.Conversations.findById(Message.ConversationId);

        if (!Message.canBeDeletedBy(UserId, Actor.Role, oConversation?.IsModerated === true)) {
            return left(new PermissionDenied('error.deleteNotOwner'));
        }

        return right(true);

    }


    private async applyDelete(Message: MessageModel, Request: Request): Promise<void> {

        await this.Repository.markDeleted(Message.Id, new Date().toISOString());
        await this.Attachments.clearForDeletion(Message.Id);
        await this.Views.deleteByMessageId(Message.Id);
        await this.Reactions.deleteByMessageId(Message.Id);
        await this.Mentions.removeFor(Message.Id);
        await this.refreshDeletedPreview(Message);
        await this.publishToMembers(Request, Message.ConversationId, {
            type: 'message.deleted',
            payload: { ConversationId: Message.ConversationId, MessageId: Message.Id }
        });

    }


    private async refreshDeletedPreview(Message: MessageModel): Promise<void> {

        if (!Message.CreatedAt) {
            return;
        }

        const sText = this.preview(Messages.text(DELETED_PREVIEW_KEY, SYSTEM_MESSAGE_LOCALE));

        await this.Conversations.updateLastMessagePreviewIf(Message.ConversationId, Message.CreatedAt, sText, DELETED_PREVIEW_KEY, SystemText.serialize({}));

    }


    private async deletedView(MessageId: string): Promise<Message> {

        const oSaved = await this.Repository.findById(MessageId) as MessageModel;

        return { ...oSaved.toEntityObject(), Text: null, CanDelete: false, MyReaction: null, ReceiptStatus: null } as Message;

    }


    private targetsOf(ConversationIds?: string[]): Either<AbstractError, string[]> {

        const aIds = [...new Set(ConversationIds ?? [])].filter((sId) => !this.isBlank(sId));

        if (!aIds.length || aIds.length > FORWARD_LIMITS.maxTargets) {
            return left(new ValidationError('error.forwardTargets', { max: FORWARD_LIMITS.maxTargets }));
        }

        return right(aIds);

    }


    private async requireForwardable(UserId: string, MessageId?: string): Promise<Either<AbstractError, MessageModel>> {

        const oFound = await this.Access.requireMemberMessage(UserId, MessageId);

        if (oFound.isLeft()) {
            return left(oFound.value);
        }

        const oMessage = oFound.value.Message;

        if (oMessage.IsSystem || oMessage.IsDeleted || oMessage.IsViewOnce) {
            return left(new ValidationError('error.forwardNotAllowed'));
        }

        return right(oMessage);

    }


    private async mediaOf(Message: MessageModel): Promise<Either<AbstractError, AttachmentSource | null>> {

        if (Message.Kind === TEXT_KIND) {
            return right(null);
        }

        const oSource = await this.Attachments.findSourceByMessageId(Message.Id);

        if (!oSource?.Content) {
            return left(new ValidationError('error.forwardNotAllowed'));
        }

        return right(oSource);

    }


    private async requirePosters(UserId: string, ConversationIds: string[]): Promise<Either<AbstractError, boolean>> {

        for (const sConversationId of ConversationIds) {

            const oPoster = await this.Access.requirePoster(sConversationId, UserId);

            if (oPoster.isLeft()) {
                return left(oPoster.value);
            }

        }

        return right(true);

    }


    private async forwardTo(ConversationId: string, UserId: string, Source: MessageModel, Media: AttachmentSource | null): Promise<MessageModel> {

        const sMessageId = this.generateUUID();
        const oCopy = Media ? Media.Attachment.forwardedTo({
            Id: this.generateUUID(),
            ConversationId,
            UploaderId: UserId,
            MessageId: sMessageId,
            UploadedAt: new Date().toISOString(),
            HasThumbnail: Media.Thumbnail !== null
        }) : null;
        const oMessage = await this.store({
            Id: sMessageId,
            ConversationId,
            SenderId: UserId,
            Kind: Source.Kind,
            Text: MessageText.normalize(Source.Text),
            IsViewOnce: false,
            IsForwarded: true,
            Mentions: NO_MENTIONS,
            LinkPreviewId: Source.LinkPreviewId
        }, oCopy);

        if (Media && oCopy) {
            await this.Attachments.createCopy(oCopy, Media);
        }

        return oMessage;

    }


    private async uploadOf(UserId: string, Input: SendMessageInput): Promise<Either<AbstractError, AttachmentModel | null>> {

        if (!Input.Upload_ID) {
            return right(null);
        }

        const oUpload = await this.Media.requireReadyUpload(UserId, Input.Conversation_ID as string, Input.Upload_ID);

        return oUpload.isLeft() ? left(oUpload.value) : right(oUpload.value);

    }


    private draftOf(Id: string, UserId: string, Input: SendMessageInput, Upload: AttachmentModel | null, Mentions: MentionTargets): MessageDraft {

        return {
            Id,
            ConversationId: Input.Conversation_ID as string,
            SenderId: UserId,
            Kind: Upload?.Kind ?? TEXT_KIND,
            Text: MessageText.normalize(Input.Text),
            ReplyToId: Input.ReplyTo_ID ?? undefined,
            IsViewOnce: Input.IsViewOnce === true,
            IsForwarded: false,
            Mentions
        };

    }


    private async store(Draft: MessageDraft, Upload: AttachmentModel | null): Promise<MessageModel> {

        await this.Repository.create(MessageModel.with({
            Id: Draft.Id,
            ConversationId: Draft.ConversationId,
            SenderId: Draft.SenderId,
            Kind: Draft.Kind,
            Text: Draft.Text || undefined,
            ReplyToId: Draft.ReplyToId,
            IsViewOnce: Draft.IsViewOnce,
            IsForwarded: Draft.IsForwarded,
            MentionsAll: Draft.Mentions.All,
            LinkPreviewId: Draft.LinkPreviewId ?? undefined,
            LinkPreviewDisabled: Draft.LinkPreviewDisabled === true
        }));

        if (Draft.Mentions.UserIds.length) {
            await this.Mentions.createFor(Draft.Id, Draft.Mentions);
        }

        const oSaved = await this.Repository.findById(Draft.Id) as MessageModel;
        const sCreatedAt = oSaved.CreatedAt as string;

        await this.writeLastMessage(Draft.ConversationId, sCreatedAt, Draft.Text, Upload, Draft.IsViewOnce);
        await this.Members.markRead(Draft.ConversationId, Draft.SenderId, sCreatedAt);

        return oSaved;

    }


    private async writeLastMessage(ConversationId: string, LastMessageAt: string, Text: string, Upload: AttachmentModel | null, ViewOnce: boolean): Promise<void> {

        const oLast = this.lastMessageOf(Text, Upload, ViewOnce);

        await this.Conversations.updateLastMessage(ConversationId, LastMessageAt, oLast.Text, oLast.Key, oLast.Args);

    }


    private lastMessageOf(Text: string, Upload: AttachmentModel | null, ViewOnce: boolean): LastMessage {

        if (!Upload) {
            return { Text: this.preview(Text) };
        }

        const oPreview = Upload.previewFor(Text, ViewOnce);

        return {
            Text: this.preview(Messages.text(oPreview.Key, SYSTEM_MESSAGE_LOCALE, oPreview.Args)),
            Key: oPreview.Key,
            Args: SystemText.serialize(oPreview.Args)
        };

    }


    private async publishCreated(Request: Request, Message: MessageModel, Mentions: MentionTargets): Promise<void> {

        const aUserIds = await this.Members.findUserIds(Message.ConversationId);

        Request.on('succeeded', () => {

            this.Hub.publish(aUserIds, {
                type: 'message.created',
                payload: { ConversationId: Message.ConversationId, MessageId: Message.Id, SenderId: Message.SenderId ?? null }
            });
            this.Push.notifyNewMessage(Message, Mentions);
            this.Receipts.notifyDelivered(Message);

        });

    }


    private async publishToMembers(Request: Request, ConversationId: string, Event: RealtimeEvent): Promise<void> {

        const aUserIds = await this.Members.findUserIds(ConversationId);

        Request.on('succeeded', () => this.Hub.publish(aUserIds, Event));

    }


    private preview(Text: string): string {

        return Text.replace(/\s+/g, ' ').slice(0, LAST_MESSAGE_PREVIEW_LENGTH);

    }

}
