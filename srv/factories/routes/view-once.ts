import { ViewOnceRoute } from '@/routes/view-once/index';
import { ViewOnceRouteImplementation } from '@/routes/view-once/implementation';
import { oViewOnceControllerFactory } from '../controllers/view-once';

const makeViewOnceRoute = (): ViewOnceRoute => {

    return new ViewOnceRouteImplementation(oViewOnceControllerFactory);

};

export const oViewOnceRouteFactory = makeViewOnceRoute();
