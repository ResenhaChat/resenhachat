import { LinkPreviewService } from '@/services/link-preview';
import { LinkPreviewServiceImplementation } from '@/services/link-preview/implementation';
import { oLinkPreviewRepositoryFactory } from '../repositories/link-preview';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oRealtimeHubFactory } from '../realtime/hub';

const makeLinkPreviewService = (): LinkPreviewService => {

    return new LinkPreviewServiceImplementation(
        oLinkPreviewRepositoryFactory,
        oMessageRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oRealtimeHubFactory
    );

};

export const oLinkPreviewServiceFactory = makeLinkPreviewService();
