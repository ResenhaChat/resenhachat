import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError, TooManyRequestsError, ValidationError } from '@/errors';
import { REACTION_LIMITS } from '@/constants/message-limits';
import { RateLimiter } from '@/infrastructure/RateLimiter';
import { ReactionEmoji } from '@/infrastructure/ReactionEmoji';
import { MessageReactionModel } from '@/models/message-reaction';
import { MessageModel } from '@/models/message';
import { RealtimeHub } from '@/realtime/hub';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { MessageReactionRepository } from '@/repositories/message-reaction';
import { AccessService } from '@/services/access';
import { ReceiptService } from '@/services/receipt';
import { ReactionService, SetReactionInput } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

export class ReactionServiceImplementation extends BaseServiceImplementation<Message> implements ReactionService {

    private readonly reactLimiter = new RateLimiter(REACTION_LIMITS.maxPerMinute, 1);

    constructor(
        private readonly Reactions: MessageReactionRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub,
        private readonly Access: AccessService,
        private readonly Receipts: ReceiptService
    ) {

        super();

    }


    public async setReaction(UserId: string, Input: SetReactionInput, Request: Request): Promise<Either<AbstractError, Message>> {

        if (!this.reactLimiter.tryConsume(UserId)) {
            return left(new TooManyRequestsError('error.tooManyReactions'));
        }

        return this.execute(async () => {

            const oFound = await this.Access.requireMemberMessage(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const oMessage = oFound.value.Message;

            if (oMessage.IsSystem || oMessage.IsDeleted) {
                return left(new ValidationError('error.reactionNotAllowed'));
            }

            const oEmoji = ReactionEmoji.parse(Input.Emoji);

            if (oEmoji.isLeft()) {
                return left(oEmoji.value);
            }

            const bChanged = await this.apply(UserId, oMessage, oEmoji.value);

            if (bChanged) {
                await this.publishReacted(Request, oMessage);
            }

            return right(await this.reactedView(UserId, oMessage, oEmoji.value));

        });

    }


    private async apply(UserId: string, Message: MessageModel, Emoji: string | null): Promise<boolean> {

        if (!Emoji) {
            return this.Reactions.remove(Message.Id, UserId);
        }

        return this.Reactions.upsert(MessageReactionModel.with({
            Id: this.generateUUID(),
            MessageId: Message.Id,
            UserId,
            Emoji
        }));

    }


    private async publishReacted(Request: Request, Message: MessageModel): Promise<void> {

        const aUserIds = await this.Members.findUserIds(Message.ConversationId);

        Request.on('succeeded', () => this.Hub.publish(aUserIds, {
            type: 'message.reacted',
            payload: { ConversationId: Message.ConversationId, MessageId: Message.Id }
        }));

    }


    /** Mesmos virtuais da leitura de mensagens: os de permissão ficam null (quem precisa recarrega a leitura). */
    private async reactedView(UserId: string, Message: MessageModel, Emoji: string | null): Promise<Message> {

        const oStatuses = await this.Receipts.statusesOf(UserId, [Message]);

        return {
            ...Message.toEntityObject(),
            ViewedByMe: null,
            ViewCount: null,
            IsExpired: null,
            CanEdit: null,
            CanDelete: null,
            MyReaction: Emoji,
            ReceiptStatus: oStatuses.get(Message.Id) ?? null
        } as Message;

    }

}
