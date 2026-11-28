import { MessageViewRepository } from '@/repositories/message-view';
import { MessageViewRepositoryImplementation } from '@/repositories/message-view/implementation';

const makeMessageViewRepository = (): MessageViewRepository => {

    return new MessageViewRepositoryImplementation();

};

export const oMessageViewRepositoryFactory = makeMessageViewRepository();
