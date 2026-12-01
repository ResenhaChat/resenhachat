import cds, { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, TooManyRequestsError, ValidationError } from '@/errors';
import { LINK_FETCH, LINK_PREVIEW, LINK_PREVIEW_STATUS } from '@/constants/link-preview';
import { ConcurrencyLimiter } from '@/infrastructure/ConcurrencyLimiter';
import { ImageProcessor } from '@/infrastructure/ImageProcessor';
import { LinkFetcher } from '@/infrastructure/LinkFetcher';
import { LinkMetadata, PageMetadata } from '@/infrastructure/LinkMetadata';
import { LinkUrl } from '@/infrastructure/LinkUrl';
import { RateLimiter } from '@/infrastructure/RateLimiter';
import { LinkPreviewModel, LinkPreviewStatus } from '@/models/link-preview';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { LinkPreviewRepository } from '@/repositories/link-preview';
import { MessageRepository } from '@/repositories/message';
import { RealtimeHub } from '@/realtime/hub';
import { LinkPreviewService, PreviewLookup } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type PreviewDraft = {
    Status: LinkPreviewStatus;
    Metadata: PageMetadata | null;
    Image: Buffer | null;
};

type FetchStop = 'busy' | 'blocked';

type MessageLink = {
    MessageId: string;
    ConversationId: string;
};

const FAILED_DRAFT: PreviewDraft = { Status: LINK_PREVIEW_STATUS.Failed, Metadata: null, Image: null };

export class LinkPreviewServiceImplementation extends BaseServiceImplementation<LinkPreviewModel> implements LinkPreviewService {

    private readonly previewLimiter = new RateLimiter(LINK_PREVIEW.previewsPerMinute, 1);

    private readonly Fetches = new ConcurrencyLimiter(LINK_FETCH.maxConcurrent);

    private readonly Log = cds.log('link-preview');

    constructor(
        private readonly Repository: LinkPreviewRepository,
        private readonly Messages: MessageRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    /** Três fases: cache (transação curta), rede (sem transação aberta) e gravação (transação curta). */
    public async previewLink(UserId: string, Url?: string | null): Promise<Either<AbstractError, LinkPreviewModel>> {

        if (!this.previewLimiter.tryConsume(UserId)) {
            return left(new TooManyRequestsError('error.tooManyPreviews'));
        }

        const oUrl = LinkUrl.parse(Url ?? '');

        if (!oUrl) {
            return left(new ValidationError('error.invalidLink'));
        }

        return this.execute(async () => {

            const oStored = await this.storedOf(oUrl);

            if (oStored?.isFresh(Date.now())) {
                await this.touch(oStored, UserId, null);
                return right(oStored);
            }

            const oDraft = await this.fetchGuarded(oUrl);

            if (oDraft.isLeft()) {
                return oDraft.value === 'busy'
                    ? left(new TooManyRequestsError('error.tooManyPreviews'))
                    : left(new ValidationError('error.invalidLink'));
            }

            const oPreview = this.previewOf(oUrl, oDraft.value);

            await this.persist(oPreview, oDraft.value.Image, UserId, null);

            return right(oPreview);

        });

    }


    /** Sem buscar: diz se a prévia da primeira URL já está no cache (Ok ou Failed válidos) ou se precisa de busca em background. */
    public async lookupFor(Text: string): Promise<PreviewLookup> {

        const sUrl = LinkUrl.firstIn(Text);

        if (!sUrl) {
            return { PreviewId: null, Pending: false };
        }

        const oStored = await this.Repository.findByUrlHash(LinkUrl.hashOf(sUrl));

        if (!oStored?.isFresh(Date.now())) {
            return { PreviewId: null, Pending: true };
        }

        return { PreviewId: oStored.Status === LINK_PREVIEW_STATUS.Ok ? oStored.Id : null, Pending: false };

    }


    /** Busca em background depois do commit; o limite de pedidos por usuário vale também aqui. */
    public refreshLater(Request: Request, MessageId: string, Text: string, UserId: string): void {

        const sUrl = LinkUrl.firstIn(Text);

        if (!sUrl || !UserId || !this.previewLimiter.tryConsume(UserId)) {
            return;
        }

        Request.on('succeeded', () => this.spawnRefresh(MessageId, sUrl, UserId));

    }


    public async removeStale(Now: Date): Promise<Either<AbstractError, number>> {

        return this.execute(async () => {

            const sCutoff = new Date(Now.getTime() - LINK_PREVIEW.staleAfterMillis).toISOString();

            await this.Repository.deleteRequestsBefore(sCutoff);

            return right(await this.Repository.deleteUnreferencedFetchedBefore(sCutoff));

        });

    }


    private spawnRefresh(MessageId: string, Url: string, UserId: string): void {

        cds.spawn({}, async () => {

            try {
                await this.refresh(MessageId, Url, UserId);
            } catch (oError) {
                this.Log.error('Falha ao buscar a prévia do link em background.', oError);
            }

        });

    }


    /** Só grava se a mensagem ainda tem essa URL e o autor não removeu a prévia; cache fresco só liga, sem nova busca. */
    private async refresh(MessageId: string, Url: string, UserId: string): Promise<void> {

        const oMessage = await cds.tx(() => this.Messages.findById(MessageId));
        const oUrl = LinkUrl.parse(Url);

        if (!oMessage || !oUrl || oMessage.IsDeleted || oMessage.LinkPreviewDisabled || LinkUrl.firstIn(oMessage.Text ?? '') !== oUrl.href) {
            return;
        }

        const oLink: MessageLink = { MessageId, ConversationId: oMessage.ConversationId };
        const oStored = await this.storedOf(oUrl);

        if (oStored?.isFresh(Date.now())) {
            this.publishUpdated(oLink, await this.touch(oStored, UserId, oLink));
            return;
        }

        const oDraft = await this.fetchGuarded(oUrl);

        if (oDraft.isLeft()) {
            return;
        }

        const oPreview = this.previewOf(oUrl, oDraft.value);

        this.publishUpdated(oLink, await this.persist(oPreview, oDraft.value.Image, UserId, oLink));

    }


    private publishUpdated(Link: MessageLink, UserIds: string[]): void {

        if (!UserIds.length) {
            return;
        }

        this.Hub.publish(UserIds, { type: 'message.updated', payload: { ConversationId: Link.ConversationId, MessageId: Link.MessageId } });

    }


    private storedOf(Url: URL): Promise<LinkPreviewModel | null> {

        return cds.tx(() => this.Repository.findByUrlHash(LinkUrl.hashOf(Url.href)));

    }


    /** Semáforo global: quando todas as buscas estão ocupadas, a chamada é descartada sem fila. */
    private async fetchGuarded(Url: URL): Promise<Either<FetchStop, PreviewDraft>> {

        if (!this.Fetches.tryAcquire()) {
            return left('busy');
        }

        try {
            return await this.draftOf(Url);
        } finally {
            this.Fetches.release();
        }

    }


    /** Só rede e processamento de imagem; nenhuma escrita no banco. Endereço bloqueado é o único erro. */
    private async draftOf(Url: URL): Promise<Either<FetchStop, PreviewDraft>> {

        const oPage = await LinkFetcher.page(Url);

        if (oPage.isLeft()) {
            return oPage.value === 'blocked' ? left('blocked') : right(FAILED_DRAFT);
        }

        const oMetadata = LinkMetadata.parse(LinkMetadata.decode(oPage.value.Body, oPage.value.Charset), oPage.value.Url);

        if (!oMetadata.Title && !oMetadata.Description) {
            return right(FAILED_DRAFT);
        }

        return right({ Status: LINK_PREVIEW_STATUS.Ok, Metadata: oMetadata, Image: await this.imageOf(oMetadata.ImageUrl) });

    }


    /** Imagem com falha não derruba a prévia: ela só fica sem imagem. */
    private async imageOf(ImageUrl: string | null): Promise<Buffer | null> {

        const oUrl = ImageUrl ? LinkUrl.parse(ImageUrl) : null;

        if (!oUrl) {
            return null;
        }

        const oImage = await LinkFetcher.image(oUrl);

        if (oImage.isLeft()) {
            return null;
        }

        return ImageProcessor.linkPreview(oImage.value.Body, oImage.value.MimeType);

    }


    private previewOf(Url: URL, Draft: PreviewDraft): LinkPreviewModel {

        return LinkPreviewModel.with({
            Id: LinkUrl.idOf(Url.href),
            Url: Url.href,
            UrlHash: LinkUrl.hashOf(Url.href),
            Title: Draft.Metadata?.Title ?? undefined,
            Description: Draft.Metadata?.Description ?? undefined,
            SiteName: Draft.Metadata?.SiteName ?? undefined,
            ImageMimeType: Draft.Image ? LINK_PREVIEW.imageMimeType : undefined,
            Status: Draft.Status,
            FetchedAt: new Date().toISOString()
        });

    }


    /** Fase 3: grava a prévia, registra quem pediu e liga na mensagem, tudo numa transação; devolve quem deve ser avisado. */
    private persist(Preview: LinkPreviewModel, Image: Buffer | null, UserId: string, Link: MessageLink | null): Promise<string[]> {

        return cds.tx(async () => {
            await this.Repository.save(Preview, Image);
            return this.linkTx(Preview, UserId, Link);
        });

    }


    /** Cache válido: só registra o pedido e, se houver mensagem, liga a prévia já existente. */
    private touch(Preview: LinkPreviewModel, UserId: string, Link: MessageLink | null): Promise<string[]> {

        return cds.tx(() => this.linkTx(Preview, UserId, Link));

    }


    private async linkTx(Preview: LinkPreviewModel, UserId: string, Link: MessageLink | null): Promise<string[]> {

        await this.Repository.recordRequest(Preview.Id, UserId);

        if (!Link || Preview.Status !== LINK_PREVIEW_STATUS.Ok) {
            return [];
        }

        await this.Messages.setLinkPreview(Link.MessageId, Preview.Id);

        return this.Members.findUserIds(Link.ConversationId);

    }

}
