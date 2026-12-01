import { Either } from '@sweet-monads/either';
import { AbstractError } from '@/errors';
import { ConversationModel } from '@/models/conversation';
import { ConversationMemberModel } from '@/models/conversation-member';
import { MessageModel } from '@/models/message';
import { BaseService } from '../base';

export type ConversationAccess = {
    Conversation: ConversationModel;
    Actor: ConversationMemberModel;
};

export type MemberMessage = {
    Message: MessageModel;
    Actor: ConversationMemberModel;
};

export interface AccessService extends BaseService<ConversationModel> {
    findConversation(ConversationId: string): Promise<Either<AbstractError, ConversationModel>>;
    requireMember(ConversationId: string, UserId: string): Promise<Either<AbstractError, ConversationAccess>>;
    requireMemberMessage(UserId: string, MessageId?: string): Promise<Either<AbstractError, MemberMessage>>;
    requirePoster(ConversationId: string, UserId: string): Promise<Either<AbstractError, ConversationAccess>>;
    requireGroupMember(ConversationId: string, UserId: string): Promise<Either<AbstractError, ConversationAccess>>;
    existingUserIds(UserIds: string[]): Promise<string[]>;
}
