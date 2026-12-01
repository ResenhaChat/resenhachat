import { ApplicationService, Request } from '@sap/cds';
import { LinkPreview } from '@models/ChatService';
import { LinkPreviewController } from '@/controllers/link-preview';
import { PreviewLinkInput } from '@/services/link-preview';
import { LinkPreviewRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class LinkPreviewRouteImplementation extends BaseRouteImplementation<LinkPreview> implements LinkPreviewRoute {

    constructor(protected readonly Controller: LinkPreviewController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('PreviewLink', this.previewLink.bind(this));

    }


    private async previewLink(Request: Request): Promise<unknown> {

        const { Url } = Request.data as PreviewLinkInput;

        return this.resultOf(Request, await this.Controller.previewLink(Request.user.id, Url));

    }

}
