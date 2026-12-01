import { ReactionService } from '@/services/reaction';
import { ReactionServiceImplementation } from '@/services/reaction/implementation';
import { oMessageReactionRepositoryFactory } from '../repositories/message-reaction';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oRealtimeHubFactory } from '../realtime/hub';
import { oAccessServiceFactory } from './access';
import { oReceiptServiceFactory } from './receipt';

const makeReactionService = (): ReactionService => {

    return new ReactionServiceImplementation(
        oMessageReactionRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oRealtimeHubFactory,
        oAccessServiceFactory,
        oReceiptServiceFactory
    );

};

export const oReactionServiceFactory = makeReactionService();
