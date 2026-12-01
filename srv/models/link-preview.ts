import { LinkPreview, LinkPreviews } from '@models/apps/dflc/resenha/entities';
import { LINK_PREVIEW, LINK_PREVIEW_STATUS } from '@/constants/link-preview';
import { AuditProperties, BaseModel } from './base';

export type LinkPreviewStatus = typeof LINK_PREVIEW_STATUS[keyof typeof LINK_PREVIEW_STATUS];

export type LinkPreviewProperties = AuditProperties & {
    Id: string;
    Url: string;
    UrlHash: string;
    Title?: string;
    Description?: string;
    SiteName?: string;
    ImageMimeType?: string;
    Status: LinkPreviewStatus;
    FetchedAt: string;
};

export class LinkPreviewModel extends BaseModel {

    constructor(private readonly properties: LinkPreviewProperties) { super(); }

    public static with(properties: LinkPreviewProperties): LinkPreviewModel {
        return new LinkPreviewModel(properties);
    }

    public static mapModel(Rows: LinkPreviews): LinkPreviewModel[] {

        return Rows.map((oRow: LinkPreview) => LinkPreviewModel.with({
            Id: oRow.ID as string,
            Url: oRow.Url as string,
            UrlHash: oRow.UrlHash as string,
            Title: oRow.Title ?? undefined,
            Description: oRow.Description ?? undefined,
            SiteName: oRow.SiteName ?? undefined,
            ImageMimeType: oRow.ImageMimeType ?? undefined,
            Status: oRow.Status as LinkPreviewStatus,
            FetchedAt: oRow.FetchedAt as string,
            ...this.retrieveAudit(oRow)
        }));

    }

    public get Id(): string { return this.properties.Id; }

    public get Url(): string { return this.properties.Url; }

    public get UrlHash(): string { return this.properties.UrlHash; }

    public get Status(): LinkPreviewStatus { return this.properties.Status; }

    public get FetchedAt(): string { return this.properties.FetchedAt; }

    public get Title(): string | undefined { return this.properties.Title; }

    public get Description(): string | undefined { return this.properties.Description; }

    public get SiteName(): string | undefined { return this.properties.SiteName; }

    public get ImageMimeType(): string | undefined { return this.properties.ImageMimeType; }

    public get HasImage(): boolean { return !!this.properties.ImageMimeType; }

    /** Cache válido: Ok por 24 h, Failed por 1 h. */
    public isFresh(Now: number): boolean {

        const iTtl = this.Status === LINK_PREVIEW_STATUS.Ok ? LINK_PREVIEW.okTtlMillis : LINK_PREVIEW.failedTtlMillis;

        return Date.parse(this.properties.FetchedAt) + iTtl > Now;

    }

    public toEntityObject(): LinkPreview {

        return this.cleanEntity({
            ID: this.properties.Id,
            Url: this.properties.Url,
            Title: this.properties.Title,
            Description: this.properties.Description,
            SiteName: this.properties.SiteName,
            ImageMimeType: this.properties.ImageMimeType,
            Status: this.properties.Status,
            HasImage: this.HasImage
        });

    }

}
