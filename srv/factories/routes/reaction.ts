import { ReactionRoute } from '@/routes/reaction/index';
import { ReactionRouteImplementation } from '@/routes/reaction/implementation';
import { oReactionControllerFactory } from '../controllers/reaction';

const makeReactionRoute = (): ReactionRoute => {

    return new ReactionRouteImplementation(oReactionControllerFactory);

};

export const oReactionRouteFactory = makeReactionRoute();
