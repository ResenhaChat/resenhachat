import { LinkPreview } from '@models/ChatService';
import { BaseController, BaseControllerResponse } from '@/controllers/base';

export interface LinkPreviewController extends BaseController<LinkPreview> {
    previewLink(UserId: string, Url: string | null | undefined): Promise<BaseControllerResponse>;
}
