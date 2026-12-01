import { MentionService } from '@/services/mention';
import { MentionServiceImplementation } from '@/services/mention/implementation';
import { oConversationRepositoryFactory } from '../repositories/conversation';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oMessageMentionRepositoryFactory } from '../repositories/message-mention';

const makeMentionService = (): MentionService => {

    return new MentionServiceImplementation(oMessageMentionRepositoryFactory, oConversationRepositoryFactory, oConversationMemberRepositoryFactory);

};

export const oMentionServiceFactory = makeMentionService();
