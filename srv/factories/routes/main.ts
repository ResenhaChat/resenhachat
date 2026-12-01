import { MainRoute } from '@/routes/main/index';
import { MainRouteImplementation } from '@/routes/main/implementation';
import { oPeopleRouteFactory } from './people';
import { oProfileRouteFactory } from './profile';
import { oConversationRouteFactory } from './conversation';
import { oMessageRouteFactory } from './message';
import { oMemberRouteFactory } from './member';
import { oPushRouteFactory } from './push';
import { oListingRouteFactory } from './listing';
import { oDirectRouteFactory } from './direct';
import { oGroupRouteFactory } from './group';
import { oMembershipRouteFactory } from './membership';
import { oInviteRouteFactory } from './invite';
import { oRoleRouteFactory } from './role';
import { oMediaRouteFactory } from './media';
import { oViewOnceRouteFactory } from './view-once';
import { oReactionRouteFactory } from './reaction';
import { oReceiptRouteFactory } from './receipt';
import { oSearchRouteFactory } from './search';
import { oPinRouteFactory } from './pin';
import { oLinkPreviewRouteFactory } from './link-preview';

const makeMainRoute = (): MainRoute => {

    return new MainRouteImplementation([
        oPeopleRouteFactory,
        oProfileRouteFactory,
        oConversationRouteFactory,
        oMessageRouteFactory,
        oMemberRouteFactory,
        oPushRouteFactory,
        oListingRouteFactory,
        oDirectRouteFactory,
        oGroupRouteFactory,
        oMembershipRouteFactory,
        oInviteRouteFactory,
        oRoleRouteFactory,
        oViewOnceRouteFactory,
        oMediaRouteFactory,
        oReactionRouteFactory,
        oReceiptRouteFactory,
        oSearchRouteFactory,
        oPinRouteFactory,
        oLinkPreviewRouteFactory
    ]);

};

export const oMainRouteFactory = makeMainRoute();
