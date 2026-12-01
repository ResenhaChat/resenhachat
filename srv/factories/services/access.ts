import { AccessService } from '@/services/access';
import { AccessServiceImplementation } from '@/services/access/implementation';
import { oConversationRepositoryFactory } from '../repositories/conversation';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oUserRepositoryFactory } from '../repositories/user';

const makeAccessService = (): AccessService => {

    return new AccessServiceImplementation(oConversationRepositoryFactory, oConversationMemberRepositoryFactory, oUserRepositoryFactory, oMessageRepositoryFactory);

};

export const oAccessServiceFactory = makeAccessService();
