import { InviteService } from '@/services/invite';
import { InviteServiceImplementation } from '@/services/invite/implementation';
import { oGroupInviteRepositoryFactory } from '../repositories/group-invite';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oAccessServiceFactory } from './access';
import { oSystemMessageServiceFactory } from './system-message';
import { oRealtimeHubFactory } from '../realtime/hub';

const makeInviteService = (): InviteService => {

    return new InviteServiceImplementation(
        oGroupInviteRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oAccessServiceFactory,
        oSystemMessageServiceFactory,
        oRealtimeHubFactory
    );

};

export const oInviteServiceFactory = makeInviteService();
