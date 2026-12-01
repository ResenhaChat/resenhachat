import { LinkPreviewController } from '@/controllers/link-preview';
import { LinkPreviewControllerImplementation } from '@/controllers/link-preview/implementation';
import { oLinkPreviewServiceFactory } from '../services/link-preview';

const makeLinkPreviewController = (): LinkPreviewController => {

    return new LinkPreviewControllerImplementation(oLinkPreviewServiceFactory);

};

export const oLinkPreviewControllerFactory = makeLinkPreviewController();
