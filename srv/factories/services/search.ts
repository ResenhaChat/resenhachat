import { SearchService } from '@/services/search';
import { SearchServiceImplementation } from '@/services/search/implementation';
import { oMessageRepositoryFactory } from '../repositories/message';
import { oAccessServiceFactory } from './access';

const makeSearchService = (): SearchService => {

    return new SearchServiceImplementation(oAccessServiceFactory, oMessageRepositoryFactory);

};

export const oSearchServiceFactory = makeSearchService();
