import { GroupInviteRepository } from '@/repositories/group-invite';
import { GroupInviteRepositoryImplementation } from '@/repositories/group-invite/implementation';

const makeGroupInviteRepository = (): GroupInviteRepository => {

    return new GroupInviteRepositoryImplementation();

};

export const oGroupInviteRepositoryFactory = makeGroupInviteRepository();
