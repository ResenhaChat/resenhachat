import { MessageMentionRepository } from '@/repositories/message-mention';
import { MessageMentionRepositoryImplementation } from '@/repositories/message-mention/implementation';

const makeMessageMentionRepository = (): MessageMentionRepository => {

    return new MessageMentionRepositoryImplementation();

};

export const oMessageMentionRepositoryFactory = makeMessageMentionRepository();
