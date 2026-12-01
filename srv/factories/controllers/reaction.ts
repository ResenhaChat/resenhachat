import { ReactionController } from '@/controllers/reaction';
import { ReactionControllerImplementation } from '@/controllers/reaction/implementation';
import { oReactionServiceFactory } from '../services/reaction';

const makeReactionController = (): ReactionController => {

    return new ReactionControllerImplementation(oReactionServiceFactory);

};

export const oReactionControllerFactory = makeReactionController();
