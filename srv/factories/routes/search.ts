import { SearchRoute } from '@/routes/search/index';
import { SearchRouteImplementation } from '@/routes/search/implementation';
import { oSearchControllerFactory } from '../controllers/search';

const makeSearchRoute = (): SearchRoute => {

    return new SearchRouteImplementation(oSearchControllerFactory);

};

export const oSearchRouteFactory = makeSearchRoute();
