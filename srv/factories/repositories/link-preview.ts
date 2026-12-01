import { LinkPreviewRepository } from '@/repositories/link-preview';
import { LinkPreviewRepositoryImplementation } from '@/repositories/link-preview/implementation';

const makeLinkPreviewRepository = (): LinkPreviewRepository => {

    return new LinkPreviewRepositoryImplementation();

};

export const oLinkPreviewRepositoryFactory = makeLinkPreviewRepository();
