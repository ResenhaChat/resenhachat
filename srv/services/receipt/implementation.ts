import cds from '@sap/cds';
import { Message } from '@models/ChatService';
import { MessageReceiptItem, MessageReceiptsResult } from '@models/apps/dflc/resenha/entities';
import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, PermissionDenied, ValidationError } from '@/errors';
import { CHANNEL_KIND } from '@/constants/conversations';
import { ConversationMemberModel } from '@/models/conversation-member';
import { MessageModel } from '@/models/message';
import { RealtimeHub } from '@/realtime/hub';
import { ConversationRepository } from '@/repositories/conversation';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { MessageRepository } from '@/repositories/message';
import { UserRepository } from '@/repositories/user';
import { AccessService } from '@/services/access';
import { MessageReceiptsInput, ReceiptService } from './protocols';
import { ReceiptRules, ReceiptStatus } from './rules';
import { BaseServiceImplementation } from '../base/implementation';

type DeliveryBatch = {
    ConversationId: string;
    DeliveredAt: string;
    ChangedIds: string[];
    Audience: string[];
};

const LOG_NAME = 'receipt';

export class ReceiptServiceImplementation extends BaseServiceImplementation<Message> implements ReceiptService {

    constructor(
        private readonly Members: ConversationMemberRepository,
        private readonly Messages: MessageRepository,
        private readonly Conversations: ConversationRepository,
        private readonly Users: UserRepository,
        private readonly Access: AccessService,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    public async statusesOf(UserId: string, Messages: MessageModel[]): Promise<Map<string, ReceiptStatus>> {

        const aOwned = Messages.filter((oMessage) => oMessage.isSentBy(UserId) && !oMessage.IsSystem && !oMessage.IsDeleted);
        const aConversationIds = [...new Set(aOwned.map((oMessage) => oMessage.ConversationId))];
        const oMembers = this.groupByConversation(await this.Members.findReceiptRows(aConversationIds));

        return new Map<string, ReceiptStatus>(aOwned.map((oMessage): [string, ReceiptStatus] => [
            oMessage.Id,
            ReceiptRules.statusOf(oMessage, oMembers.get(oMessage.ConversationId) ?? [])
        ]));

    }


    /** Depois do commit da mensagem: marca como recebida nos destinatários com socket aberto e avisa só o remetente. Nunca falha. */
    public async notifyDelivered(Message: MessageModel): Promise<void> {

        try {

            const oBatch = await cds.tx(() => this.deliverToOnline(Message));

            this.publish([oBatch]);

        } catch (oError) {

            cds.log(LOG_NAME).error('Falha ao registrar entrega da mensagem.', oError);

        }

    }


    /** Ao conectar (ou reconectar): o que chegou nas conversas do usuário desde a última entrega vira entregue agora. */
    public async deliverOnConnect(UserId: string): Promise<void> {

        const sNow = new Date().toISOString();
        const aBatches = await cds.tx(() => this.deliverPending(UserId, sNow));

        this.publish(aBatches);

    }


    public async messageReceipts(UserId: string, Input: MessageReceiptsInput): Promise<Either<AbstractError, MessageReceiptsResult>> {

        return this.execute(async () => {

            const oFound = await this.Access.requireMemberMessage(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const oMessage = oFound.value.Message;

            if (oMessage.IsSystem || oMessage.IsDeleted) {
                return left(new ValidationError('error.receiptsNotAllowed'));
            }

            if (!oMessage.isSentBy(UserId)) {
                return left(new PermissionDenied('error.receiptsNotOwner'));
            }

            return right(await this.resultOf(oMessage));

        });

    }


    private async deliverToOnline(Message: MessageModel): Promise<DeliveryBatch> {

        const sSentAt = Message.CreatedAt ?? '';
        const aRecipientIds = await this.Members.findRecipientIds(Message.ConversationId, sSentAt, Message.SenderId ?? '');
        const aOnlineIds = aRecipientIds.filter((sUserId) => this.Hub.isOnline(sUserId));

        return {
            ConversationId: Message.ConversationId,
            DeliveredAt: sSentAt,
            ChangedIds: await this.Members.markDelivered(Message.ConversationId, aOnlineIds, sSentAt),
            Audience: Message.SenderId ? [Message.SenderId] : []
        };

    }


    private async deliverPending(UserId: string, DeliveredAt: string): Promise<DeliveryBatch[]> {

        const aPending = await this.Members.findPendingDeliveries(UserId);

        if (!aPending.length) {
            return [];
        }

        await this.Members.markDeliveredInConversations(UserId, aPending.map((oPending) => oPending.ConversationId), DeliveredAt);

        const aBatches: DeliveryBatch[] = [];

        for (const oPending of aPending) {

            aBatches.push({
                ConversationId: oPending.ConversationId,
                DeliveredAt,
                ChangedIds: [UserId],
                Audience: await this.Messages.findSenderIdsSince(oPending.ConversationId, oPending.Since, UserId)
            });

        }

        return aBatches;

    }


    /** Um evento por lote: UserIds são quem avançou a entrega; o público é só quem enviou as mensagens do lote. */
    private publish(aBatches: DeliveryBatch[]): void {

        aBatches
            .filter((oBatch) => oBatch.ChangedIds.length > 0 && oBatch.Audience.length > 0)
            .forEach((oBatch) => this.Hub.publish(oBatch.Audience, {
                type: 'conversation.delivered',
                payload: { ConversationId: oBatch.ConversationId, UserIds: oBatch.ChangedIds, LastDeliveredAt: oBatch.DeliveredAt }
            }));

    }


    private async resultOf(Message: MessageModel): Promise<MessageReceiptsResult> {

        const oConversation = await this.Conversations.findById(Message.ConversationId);
        const aRecipients = ReceiptRules.recipientsOf(Message, await this.Members.findByConversationIds([Message.ConversationId]));
        const bItemsVisible = oConversation?.Kind !== CHANNEL_KIND;
        const oNames = bItemsVisible ? await this.namesOf(aRecipients) : new Map<string, string>();
        const sSentAt = Message.CreatedAt ?? '';

        return {
            Total: aRecipients.length,
            ReadCount: aRecipients.filter((oMember) => ReceiptRules.readAt(oMember, sSentAt) !== null).length,
            DeliveredCount: aRecipients.filter((oMember) => ReceiptRules.deliveredAt(oMember, sSentAt) !== null).length,
            Items: bItemsVisible ? aRecipients.map((oMember) => this.itemOf(oMember, oNames, sSentAt)) : []
        };

    }


    /** Fase 5: UserSettings.ReadReceipts deve filtrar aqui o ReadAt de quem desligou a confirmação de leitura. */
    private itemOf(Member: ConversationMemberModel, Names: Map<string, string>, SentAt: string): MessageReceiptItem {

        return {
            User_ID: Member.UserId,
            DisplayName: Names.get(Member.UserId) ?? '',
            ReadAt: ReceiptRules.readAt(Member, SentAt),
            DeliveredAt: ReceiptRules.deliveredAt(Member, SentAt)
        };

    }


    private async namesOf(Members: ConversationMemberModel[]): Promise<Map<string, string>> {

        const aUsers = await this.Users.findByIds(Members.map((oMember) => oMember.UserId));

        return new Map<string, string>(aUsers.map((oUser): [string, string] => [oUser.Id, oUser.DisplayName ?? '']));

    }


    private groupByConversation(Members: ConversationMemberModel[]): Map<string, ConversationMemberModel[]> {

        const oGroups = new Map<string, ConversationMemberModel[]>();

        Members.forEach((oMember) => oGroups.set(oMember.ConversationId, [...(oGroups.get(oMember.ConversationId) ?? []), oMember]));

        return oGroups;

    }

}
