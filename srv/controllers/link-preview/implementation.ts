import { LinkPreview } from '@models/ChatService';
import { BaseControllerResponse } from '@/controllers/base';
import { LinkPreviewService } from '@/services/link-preview';
import { LinkPreviewController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class LinkPreviewControllerImplementation extends BaseControllerImplementation<LinkPreview> implements LinkPreviewController {

    constructor(protected readonly Service: LinkPreviewService) {

        super();

    }


    public async previewLink(UserId: string, Url: string | null | undefined): Promise<BaseControllerResponse> {

        const oResult = await this.Service.previewLink(UserId, Url);

        return this.respond(oResult.map((oPreview) => oPreview.toEntityObject()), 200);

    }

}
