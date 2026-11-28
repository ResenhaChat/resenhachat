import cds, { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, GoneError, NotFoundError, PermissionDenied } from '@/errors';
import { MediaDelivery } from '@/infrastructure/MediaDelivery';
import { UniqueViolation } from '@/infrastructure/UniqueViolation';
import { MessageModel } from '@/models/message';
import { MessageViewModel } from '@/models/message-view';
import { AttachmentRepository } from '@/repositories/attachment';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { MessageRepository } from '@/repositories/message';
import { MessageViewRepository } from '@/repositories/message-view';
import { RealtimeHub } from '@/realtime/hub';
import { ViewOnceService } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

const THUMBNAIL_PROPERTY = 'Thumbnail';

export class ViewOnceServiceImplementation extends BaseServiceImplementation<MessageModel> implements ViewOnceService {

    private readonly log = cds.log('view-once');


    constructor(
        private readonly Attachments: AttachmentRepository,
        private readonly Messages: MessageRepository,
        private readonly Views: MessageViewRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    public async openStream(UserId: string, AttachmentId: string, MessageId: string, Property: string, Download: boolean, Request: Request): Promise<Either<AbstractError, boolean>> {

        return this.execute<boolean>(async () => {

            const oMessage = await this.Messages.findById(MessageId);

            if (!oMessage?.IsViewOnce) {
                return left(new NotFoundError('error.uploadNotFound'));
            }

            const oGuard = this.guard(oMessage, UserId, Property, Download);

            if (oGuard.isLeft()) {
                return oGuard;
            }

            const oRegistered = await this.register(UserId, AttachmentId, oMessage);

            if (oRegistered.isLeft()) {
                return oRegistered;
            }

            this.publishViewedOnCommit(Request, oMessage, UserId);
            MediaDelivery.whenResponded(() => {

                void this.expireIfExhausted(oMessage, AttachmentId);

            });

            return right(true);

        });

    }


    public async expireExhausted(): Promise<Either<AbstractError, number>> {

        return this.execute<number>(async () => {

            const aAttachments = await this.Attachments.findViewOnceWithContent();
            let iExpired = 0;

            for (const oAttachment of aAttachments) {

                const oMessage = await this.Messages.findById(oAttachment.MessageId);

                if (oMessage && await this.expireIfExhausted(oMessage, oAttachment.AttachmentId)) {
                    iExpired += 1;
                }

            }

            return right(iExpired);

        });

    }


    private guard(Message: MessageModel, UserId: string, Property: string, Download: boolean): Either<AbstractError, boolean> {

        if (Property === THUMBNAIL_PROPERTY) {
            return left(new NotFoundError('error.viewOnceThumbnailNotFound'));
        }

        if (Download) {
            return left(new PermissionDenied('error.viewOnceDownload'));
        }

        if (Message.SenderId === UserId) {
            return left(new PermissionDenied('error.viewOnceSender'));
        }

        return right(true);

    }


    private async register(UserId: string, AttachmentId: string, Message: MessageModel): Promise<Either<AbstractError, boolean>> {

        if (!(await this.Attachments.hasContent(AttachmentId)) || !(await this.isRecipient(UserId, Message))) {
            return left(new GoneError('error.viewOnceExpired'));
        }

        if (await this.Views.exists(Message.Id, UserId)) {
            return left(new GoneError('error.viewOnceAlreadyViewed'));
        }

        try {

            await this.Views.create(MessageViewModel.with({ Id: this.generateUUID(), MessageId: Message.Id, UserId }));

        } catch (oError) {

            if (UniqueViolation.isError(oError)) {
                return left(new GoneError('error.viewOnceAlreadyViewed'));
            }

            throw oError;

        }

        return right(true);

    }


    private publishViewedOnCommit(Request: Request, Message: MessageModel, UserId: string): void {

        Request.on('succeeded', () => {

            this.Hub.publish(this.senderOf(Message), {
                type: 'message.viewed',
                payload: { ConversationId: Message.ConversationId, MessageId: Message.Id, UserId }
            });

        });

    }


    /** Apaga o binário quando todos os destinatários abriram; roda em transação própria, depois da resposta. */
    private async expireIfExhausted(Message: MessageModel, AttachmentId: string): Promise<boolean> {

        try {

            return await cds.tx(async () => {

                const aRecipientIds = await this.recipientIdsOf(Message);
                const aViewerIds = (await this.Views.findByMessageIds([Message.Id])).map((oView) => oView.UserId);

                if (!aRecipientIds.every((sUserId) => aViewerIds.includes(sUserId))) {
                    return false;
                }

                await this.Attachments.clearContent(AttachmentId);

                return true;

            });

        } catch (oError) {

            this.log.error('Falha ao apagar o conteúdo de visualização única.', oError);

            return false;

        }

    }


    private async isRecipient(UserId: string, Message: MessageModel): Promise<boolean> {

        return (await this.recipientIdsOf(Message)).includes(UserId);

    }


    /** Destinatários: membros que já estavam na conversa quando a mensagem foi enviada, exceto o remetente. */
    private recipientIdsOf(Message: MessageModel): Promise<string[]> {

        return this.Members.findRecipientIds(Message.ConversationId, Message.CreatedAt ?? '', Message.SenderId ?? '');

    }


    private senderOf(Message: MessageModel): string[] {

        return Message.SenderId ? [Message.SenderId] : [];

    }

}
