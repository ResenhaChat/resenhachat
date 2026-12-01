import { ListingService } from '@/services/listing';
import { ListingServiceImplementation } from '@/services/listing/implementation';
import { oAttachmentRepositoryFactory } from '../repositories/attachment';
import { oConversationRepositoryFactory } from '../repositories/conversation';
import { oConversationMemberRepositoryFactory } from '../repositories/conversation-member';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oMessageReactionRepositoryFactory } from '../repositories/message-reaction';
import { oMessageViewRepositoryFactory } from '../repositories/message-view';
import { oUserRepositoryFactory } from '../repositories/user';
import { oReceiptServiceFactory } from './receipt';

const makeListingService = (): ListingService => {

    return new ListingServiceImplementation(
        oConversationRepositoryFactory,
        oConversationMemberRepositoryFactory,
        oUserRepositoryFactory,
        oMessageRepositoryFactory,
        oMessageViewRepositoryFactory,
        oAttachmentRepositoryFactory,
        oMessageReactionRepositoryFactory,
        oReceiptServiceFactory
    );

};

export const oListingServiceFactory = makeListingService();
