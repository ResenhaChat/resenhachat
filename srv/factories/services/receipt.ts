import { ReceiptService } from '@/services/receipt';
import { ReceiptServiceImplementation } from '@/services/receipt/implementation';
import { oConversationRepositoryFactory } from '../repositories/conversation';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oUserRepositoryFactory } from '../repositories/user';
import { oRealtimeHubFactory } from '../realtime/hub';
import { oAccessServiceFactory } from './access';

const makeReceiptService = (): ReceiptService => {

    return new ReceiptServiceImplementation(
        oConversationMemberRepositoryFactory,
        oMessageRepositoryFactory,
        oConversationRepositoryFactory,
        oUserRepositoryFactory,
        oAccessServiceFactory,
        oRealtimeHubFactory
    );

};

export const oReceiptServiceFactory = makeReceiptService();
