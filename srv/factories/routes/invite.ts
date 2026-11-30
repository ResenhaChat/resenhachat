import { InviteRoute } from '@/routes/invite/index';
import { InviteRouteImplementation } from '@/routes/invite/implementation';
import { oInviteControllerFactory } from '../controllers/invite';

const makeInviteRoute = (): InviteRoute => {

    return new InviteRouteImplementation(oInviteControllerFactory);

};

export const oInviteRouteFactory = makeInviteRoute();
