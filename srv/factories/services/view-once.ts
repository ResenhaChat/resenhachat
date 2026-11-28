import { ViewOnceService } from '@/services/view-once';
import { ViewOnceServiceImplementation } from '@/services/view-once/implementation';
import { oAttachmentRepositoryFactory } from '../repositories/attachment';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oMessageViewRepositoryFactory } from '../repositories/message-view';
import { oRealtimeHubFactory } from '../realtime/hub';

const makeViewOnceService = (): ViewOnceService => {

    return new ViewOnceServiceImplementation(
        oAttachmentRepositoryFactory,
        oMessageRepositoryFactory,
        oMessageViewRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oRealtimeHubFactory
    );

};

export const oViewOnceServiceFactory = makeViewOnceService();
