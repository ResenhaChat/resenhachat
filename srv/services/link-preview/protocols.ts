import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { AbstractError } from '@/errors';
import { LinkPreviewModel } from '@/models/link-preview';
import { BaseService } from '../base';

export type PreviewLinkInput = {
    Url?: string | null;
};

export type PreviewLookup = {
    PreviewId: string | null;
    Pending: boolean;
};

export interface LinkPreviewService extends BaseService<LinkPreviewModel> {
    previewLink(UserId: string, Url?: string | null): Promise<Either<AbstractError, LinkPreviewModel>>;
    lookupFor(Text: string): Promise<PreviewLookup>;
    refreshLater(Request: Request, MessageId: string, Text: string, UserId: string): void;
    removeStale(Now: Date): Promise<Either<AbstractError, number>>;
}
