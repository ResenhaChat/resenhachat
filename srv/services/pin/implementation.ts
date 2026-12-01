import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Message } from '@models/ChatService';
import { AbstractError, ConflictError, NotFoundError, PermissionDenied, ValidationError } from '@/errors';
import { PIN_LIMITS } from '@/constants/message-limits';
import { MessageModel } from '@/models/message';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { ConversationRepository } from '@/repositories/conversation';
import { MessageRepository } from '@/repositories/message';
import { RealtimeHub } from '@/realtime/hub';
import { AccessService } from '@/services/access';
import { SystemMessageService } from '@/services/system-message';
import { PinInput, PinService } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type PinTarget = {
    Message: MessageModel;
    Role: string | null;
    Moderated: boolean;
};

const SYSTEM_PINNED_KEY = 'system.messagePinned';

export class PinServiceImplementation extends BaseServiceImplementation<Message> implements PinService {

    constructor(
        private readonly Repository: MessageRepository,
        private readonly Conversations: ConversationRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Access: AccessService,
        private readonly SystemMessages: SystemMessageService,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    public async pinMessage(UserId: string, Input: PinInput, Request: Request): Promise<Either<AbstractError, Message>> {

        return this.execute(async () => {

            const oTarget = await this.targetOf(UserId, Input.Message_ID);

            if (oTarget.isLeft()) {
                return left(oTarget.value);
            }

            const { Message: oMessage, Role, Moderated } = oTarget.value;

            if (!oMessage.AllowsPin) {
                return left(new ValidationError('error.pinNotAllowed'));
            }

            if (!oMessage.canManagePinsBy(Role, Moderated)) {
                return left(new PermissionDenied('error.pinForbidden'));
            }

            if (!oMessage.IsPinned) {

                const oRoom = await this.requireRoom(oMessage.ConversationId);

                if (oRoom.isLeft()) {
                    return left(oRoom.value);
                }

                await this.Repository.setPin(oMessage.Id, new Date().toISOString(), UserId);
                await this.SystemMessages.announce(Request, oMessage.ConversationId, { Key: SYSTEM_PINNED_KEY, ActorId: UserId });
                await this.publish(Request, oMessage.ConversationId, oMessage.Id, true);

            }

            return this.viewOf(oMessage.Id, oTarget.value);

        });

    }


    public async unpinMessage(UserId: string, Input: PinInput, Request: Request): Promise<Either<AbstractError, Message>> {

        return this.execute(async () => {

            const oTarget = await this.targetOf(UserId, Input.Message_ID);

            if (oTarget.isLeft()) {
                return left(oTarget.value);
            }

            const { Message: oMessage, Role, Moderated } = oTarget.value;

            if (!oMessage.canManagePinsBy(Role, Moderated)) {
                return left(new PermissionDenied('error.pinForbidden'));
            }

            if (oMessage.IsPinned) {

                await this.Repository.setPin(oMessage.Id, null, null);
                await this.publish(Request, oMessage.ConversationId, oMessage.Id, false);

            }

            return this.viewOf(oMessage.Id, oTarget.value);

        });

    }


    private async targetOf(UserId: string, MessageId?: string): Promise<Either<AbstractError, PinTarget>> {

        const oFound = await this.Access.requireMemberMessage(UserId, MessageId);

        if (oFound.isLeft()) {
            return left(oFound.value);
        }

        const oConversation = await this.Conversations.findById(oFound.value.Message.ConversationId);

        return right({
            Message: oFound.value.Message,
            Role: oFound.value.Actor.Role,
            Moderated: oConversation?.IsModerated === true
        });

    }


    /** A conversa é travada antes de contar: duas fixações simultâneas não passam do limite. */
    private async requireRoom(ConversationId: string): Promise<Either<AbstractError, boolean>> {

        await this.Conversations.lockForPin(ConversationId);

        const iPinned = await this.Repository.countPinned(ConversationId);

        if (iPinned >= PIN_LIMITS.maxPinned) {
            return left(new ConflictError('error.pinLimit', { max: PIN_LIMITS.maxPinned }));
        }

        return right(true);

    }


    private async viewOf(MessageId: string, Target: PinTarget): Promise<Either<AbstractError, Message>> {

        const oSaved = await this.Repository.findById(MessageId);

        if (!oSaved) {
            return left(new NotFoundError('error.messageNotFound'));
        }

        return right({ ...oSaved.toEntityObject(), CanPin: oSaved.canBePinnedBy(Target.Role, Target.Moderated) } as Message);

    }


    private async publish(Request: Request, ConversationId: string, MessageId: string, Pinned: boolean): Promise<void> {

        const aUserIds = await this.Members.findUserIds(ConversationId);

        Request.on('succeeded', () => this.Hub.publish(aUserIds, {
            type: 'message.pinned',
            payload: { ConversationId, MessageId, Pinned }
        }));

    }

}
