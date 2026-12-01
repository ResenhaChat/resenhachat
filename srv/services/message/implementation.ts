import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError, NotFoundError, PermissionDenied, ValidationError } from '@/errors';
import { LAST_MESSAGE_PREVIEW_LENGTH, SYSTEM_MESSAGE_LOCALE } from '@/constants/conversations';
import { EDIT_WINDOW_MINUTES } from '@/constants/message-limits';
import { Messages } from '@/infrastructure/Messages';
import { MessageText } from '@/infrastructure/MessageText';
import { SystemText } from '@/infrastructure/SystemText';
import { AttachmentModel } from '@/models/attachment';
import { MessageModel } from '@/models/message';
import { AttachmentRepository } from '@/repositories/attachment';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { ConversationRepository } from '@/repositories/conversation';
import { MessageRepository } from '@/repositories/message';
import { RealtimeHub } from '@/realtime/hub';
import { AccessService } from '@/services/access';
import { MediaService } from '@/services/media';
import { PushService } from '@/services/push';
import { EditMessageInput, MessageService, SendMessageInput } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type LastMessage = {
    Text: string;
    Key?: string;
    Args?: string;
};

export class MessageServiceImplementation extends BaseServiceImplementation<Message> implements MessageService {

    constructor(
        private readonly Repository: MessageRepository,
        private readonly Conversations: ConversationRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub,
        private readonly Push: PushService,
        private readonly Media: MediaService,
        private readonly Access: AccessService,
        private readonly Attachments: AttachmentRepository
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

            const oMessage = await this.store(sConversationId, UserId, Input, oUpload.value);

            if (oUpload.value) {

                const oLinked = await this.Media.linkToMessage(oUpload.value.Id, oMessage.Id, oMessage.IsViewOnce);

                if (oLinked.isLeft()) {
                    return left(oLinked.value);
                }

            }

            await this.publishCreated(Request, oMessage);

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
            const oText = MessageText.check(sText, oMessage.Kind === 'Text');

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

        const oMessage = this.isBlank(MessageId) ? null : await this.Repository.findById(MessageId as string);
        const oMembership = oMessage ? await this.Members.findMembership(oMessage.ConversationId, UserId) : null;

        if (!oMessage || !oMembership) {
            return left(new NotFoundError('error.messageNotFound'));
        }

        const oPoster = await this.Access.requirePoster(oMessage.ConversationId, UserId);

        if (oPoster.isLeft()) {
            return left(oPoster.value);
        }

        return right(oMessage);

    }


    private async applyEdit(Message: MessageModel, Text: string, Request: Request): Promise<void> {

        await this.Repository.updateText(Message.Id, Text || null, new Date().toISOString());
        await this.refreshLastMessage(Message, Text);
        await this.publishUpdated(Request, Message);

    }


    private async refreshLastMessage(Message: MessageModel, Text: string): Promise<void> {

        if (!Message.CreatedAt) {
            return;
        }

        const oUpload = Message.Kind === 'Text' ? null : await this.Attachments.findByMessageId(Message.Id);
        const oLast = this.lastMessageOf(Text, oUpload, false);

        await this.Conversations.updateLastMessagePreviewIf(Message.ConversationId, Message.CreatedAt, oLast.Text, oLast.Key, oLast.Args);

    }


    private async uploadOf(UserId: string, Input: SendMessageInput): Promise<Either<AbstractError, AttachmentModel | null>> {

        if (!Input.Upload_ID) {
            return right(null);
        }

        const oUpload = await this.Media.requireReadyUpload(UserId, Input.Conversation_ID as string, Input.Upload_ID);

        return oUpload.isLeft() ? left(oUpload.value) : right(oUpload.value);

    }


    private async store(ConversationId: string, UserId: string, Input: SendMessageInput, Upload: AttachmentModel | null): Promise<MessageModel> {

        const sText = MessageText.normalize(Input.Text);
        const bViewOnce = Input.IsViewOnce === true;
        const oNew = MessageModel.with({
            Id: this.generateUUID(),
            ConversationId,
            SenderId: UserId,
            Kind: Upload?.Kind ?? 'Text',
            Text: sText || undefined,
            ReplyToId: Input.ReplyTo_ID ?? undefined,
            IsViewOnce: bViewOnce
        });

        await this.Repository.create(oNew);

        const oSaved = await this.Repository.findById(oNew.Id) as MessageModel;
        const sCreatedAt = oSaved.CreatedAt as string;

        await this.writeLastMessage(ConversationId, sCreatedAt, sText, Upload, bViewOnce);
        await this.Members.markRead(ConversationId, UserId, sCreatedAt);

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


    private async publishCreated(Request: Request, Message: MessageModel): Promise<void> {

        const aUserIds = await this.Members.findUserIds(Message.ConversationId);

        Request.on('succeeded', () => {

            this.Hub.publish(aUserIds, {
                type: 'message.created',
                payload: { ConversationId: Message.ConversationId, MessageId: Message.Id, SenderId: Message.SenderId ?? null }
            });
            this.Push.notifyNewMessage(Message);

        });

    }


    private async publishUpdated(Request: Request, Message: MessageModel): Promise<void> {

        const aUserIds = await this.Members.findUserIds(Message.ConversationId);

        Request.on('succeeded', () => {

            this.Hub.publish(aUserIds, {
                type: 'message.updated',
                payload: { ConversationId: Message.ConversationId, MessageId: Message.Id }
            });

        });

    }


    private preview(Text: string): string {

        return Text.replace(/\s+/g, ' ').slice(0, LAST_MESSAGE_PREVIEW_LENGTH);

    }

}
