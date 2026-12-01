import { PinService } from '@/services/pin';
import { PinServiceImplementation } from '@/services/pin/implementation';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oConversationRepositoryFactory } from '../repositories/conversation';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oRealtimeHubFactory } from '../realtime/hub';
import { oAccessServiceFactory } from './access';
import { oSystemMessageServiceFactory } from './system-message';

const makePinService = (): PinService => {

    return new PinServiceImplementation(
        oMessageRepositoryFactory,
        oConversationRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oAccessServiceFactory,
        oSystemMessageServiceFactory,
        oRealtimeHubFactory
    );

};

export const oPinServiceFactory = makePinService();
