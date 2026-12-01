import { LinkPreviewModel } from '@/models/link-preview';
import { BaseRepository } from '../base';

export interface LinkPreviewRepository extends BaseRepository<LinkPreviewModel> {
    findByUrlHash(UrlHash: string): Promise<LinkPreviewModel | null>;
    save(Preview: LinkPreviewModel, Image: Buffer | null): Promise<void>;
    recordRequest(PreviewId: string, UserId: string): Promise<void>;
    deleteRequestsBefore(RequestedBefore: string): Promise<number>;
    deleteUnreferencedFetchedBefore(FetchedBefore: string): Promise<number>;
}
