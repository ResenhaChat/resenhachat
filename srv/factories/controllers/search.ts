import { SearchController } from '@/controllers/search';
import { SearchControllerImplementation } from '@/controllers/search/implementation';
import { oSearchServiceFactory } from '../services/search';

const makeSearchController = (): SearchController => {

    return new SearchControllerImplementation(oSearchServiceFactory);

};

export const oSearchControllerFactory = makeSearchController();
