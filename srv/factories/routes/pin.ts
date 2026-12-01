import { PinRoute } from '@/routes/pin/index';
import { PinRouteImplementation } from '@/routes/pin/implementation';
import { oPinControllerFactory } from '../controllers/pin';

const makePinRoute = (): PinRoute => {

    return new PinRouteImplementation(oPinControllerFactory);

};

export const oPinRouteFactory = makePinRoute();
