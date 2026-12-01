import { MessageReactionRepository } from '@/repositories/message-reaction';
import { MessageReactionRepositoryImplementation } from '@/repositories/message-reaction/implementation';

const makeMessageReactionRepository = (): MessageReactionRepository => {

    return new MessageReactionRepositoryImplementation();

};

export const oMessageReactionRepositoryFactory = makeMessageReactionRepository();
