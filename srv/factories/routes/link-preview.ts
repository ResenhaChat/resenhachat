import { LinkPreviewRoute } from '@/routes/link-preview/index';
import { LinkPreviewRouteImplementation } from '@/routes/link-preview/implementation';
import { oLinkPreviewControllerFactory } from '../controllers/link-preview';

const makeLinkPreviewRoute = (): LinkPreviewRoute => {

    return new LinkPreviewRouteImplementation(oLinkPreviewControllerFactory);

};

export const oLinkPreviewRouteFactory = makeLinkPreviewRoute();
