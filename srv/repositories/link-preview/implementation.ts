import cds from '@sap/cds';
import { LinkPreviews } from '@models/apps/dflc/resenha/entities';
import { ServiceLocator } from '@/infrastructure/ServiceLocator';
import { LinkPreviewModel } from '@/models/link-preview';
import { LinkPreviewRepository } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

const PREVIEW_COLUMNS: readonly string[] = ['ID', 'Url', 'UrlHash', 'Title', 'Description', 'SiteName', 'ImageMimeType', 'Status', 'FetchedAt', 'createdAt', 'createdBy', 'modifiedAt', 'modifiedBy'];

const REQUESTS_ENTITY = 'LinkPreviewRequests';

const MESSAGES_ENTITY = 'Messages';

type ReferenceRow = { LinkPreview_ID?: string | null; Preview_ID?: string | null };

export class LinkPreviewRepositoryImplementation extends BaseRepositoryImplementation<LinkPreviewModel> implements LinkPreviewRepository {

    public async findByUrlHash(UrlHash: string): Promise<LinkPreviewModel | null> {

        const oRows = await cds.run(SELECT.from(this.getEntity()).columns(...PREVIEW_COLUMNS).where({ UrlHash }));

        return this.mapResult(oRows)[0] ?? null;

    }


    /** Grava ou atualiza pela ID (determinística pela URL); a imagem vai junto (null limpa a anterior). */
    public async save(Preview: LinkPreviewModel, Image: Buffer | null): Promise<void> {

        await cds.run(UPSERT.into(this.getEntity()).entries({
            ID: Preview.Id,
            UrlHash: Preview.UrlHash,
            Url: Preview.Url,
            Title: Preview.Title ?? null,
            Description: Preview.Description ?? null,
            SiteName: Preview.SiteName ?? null,
            Image,
            ImageMimeType: Image ? Preview.ImageMimeType ?? null : null,
            Status: Preview.Status,
            FetchedAt: Preview.FetchedAt
        }));

    }


    public async recordRequest(PreviewId: string, UserId: string): Promise<void> {

        await cds.run(UPSERT.into(ServiceLocator.getEntity(REQUESTS_ENTITY)).entries({
            Preview_ID: PreviewId,
            User_ID: UserId,
            RequestedAt: new Date().toISOString()
        }));

    }


    public async deleteRequestsBefore(RequestedBefore: string): Promise<number> {

        const iDeleted = await cds.run(DELETE.from(ServiceLocator.getEntity(REQUESTS_ENTITY)).where({ RequestedAt: { '<': RequestedBefore } }));

        return Number(iDeleted ?? 0);

    }


    /** Prévias buscadas antes do corte e sem nenhuma referência (mensagem ou pedido). Referências vêm em CQL; o filtro final também. */
    public async deleteUnreferencedFetchedBefore(FetchedBefore: string): Promise<number> {

        const aReferenced = await this.referencedPreviewIds();
        const oWhere = aReferenced.length
            ? { FetchedAt: { '<': FetchedBefore }, ID: { nin: aReferenced } }
            : { FetchedAt: { '<': FetchedBefore } };
        const iDeleted = await cds.run(DELETE.from(this.getEntity()).where(oWhere));

        return Number(iDeleted ?? 0);

    }


    protected entityName(): string {

        return 'LinkPreviews';

    }


    protected mapResult(Rows: unknown[]): LinkPreviewModel[] {

        return LinkPreviewModel.mapModel(Rows as LinkPreviews);

    }


    private async referencedPreviewIds(): Promise<string[]> {

        const oMessages: ReferenceRow[] = await cds.run(
            SELECT.from(ServiceLocator.getEntity(MESSAGES_ENTITY)).columns('LinkPreview_ID').where({ LinkPreview_ID: { '!=': null } })
        );
        const oRequests: ReferenceRow[] = await cds.run(
            SELECT.from(ServiceLocator.getEntity(REQUESTS_ENTITY)).columns('Preview_ID')
        );
        const aIds = [...oMessages.map((oRow) => oRow.LinkPreview_ID), ...oRequests.map((oRow) => oRow.Preview_ID)];

        return [...new Set(aIds.filter((sId): sId is string => !!sId))];

    }

}
