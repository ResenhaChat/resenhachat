import { InviteController } from '@/controllers/invite';
import { InviteControllerImplementation } from '@/controllers/invite/implementation';
import { oInviteServiceFactory } from '../services/invite';

const makeInviteController = (): InviteController => {

    return new InviteControllerImplementation(oInviteServiceFactory);

};

export const oInviteControllerFactory = makeInviteController();
