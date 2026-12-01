import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Conversation } from '@models/ChatService';
import { AbstractError, PermissionDenied, ValidationError } from '@/errors';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { RealtimeHub } from '@/realtime/hub';
import { ConversationService, MarkAsReadInput } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

export class ConversationServiceImplementation extends BaseServiceImplementation<Conversation> implements ConversationService {

    constructor(
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    public async markAsRead(UserId: string, Input: MarkAsReadInput, Request: Request): Promise<Either<AbstractError, boolean>> {

        if (this.isBlank(Input.Conversation_ID)) {
            return left(new ValidationError('error.conversationRequired'));
        }

        return this.execute(async () => {

            const sConversationId = Input.Conversation_ID as string;
            const oMember = await this.Members.findMembership(sConversationId, UserId);

            if (!oMember) {
                return left(new PermissionDenied('error.notConversationMember'));
            }

            const sReadAt = new Date().toISOString();

            await this.Members.markRead(sConversationId, UserId, sReadAt);
            await this.Members.markDelivered(sConversationId, [UserId], sReadAt);

            const aUserIds = await this.Members.findUserIds(sConversationId);

            // Leitura vai a todos os membros por enquanto; a fase 5 (ReadReceipts) restringe quem vê a leitura.
            Request.on('succeeded', () => this.Hub.publish(aUserIds, {
                type: 'conversation.read',
                payload: { ConversationId: sConversationId, UserId, LastReadAt: sReadAt }
            }));

            return right(true);

        });

    }

}
