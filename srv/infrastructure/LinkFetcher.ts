import dns from 'node:dns';
import http, { IncomingMessage } from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Either, left, right } from '@sweet-monads/either';
import { IMAGE_FORMATS } from '@/constants/media';
import { LINK_FETCH } from '@/constants/link-preview';
import { LinkAddress } from './LinkAddress';
import { LinkUrl } from './LinkUrl';

export type LinkFailure = 'blocked' | 'failed';

export type LinkContent = {
    MimeType: string;
    Charset: string | null;
    Body: Buffer;
    Url: URL;
};

type Accepted = {
    MaxBytes: number;
    Accepts: (MimeType: string) => boolean;
};

type RawReply = {
    Status: number;
    Location?: string;
    MimeType: string;
    Charset: string | null;
    Body: Buffer;
};

type Hop = { Redirect: URL } | { Content: LinkContent };

const HTML_MIME_TYPES: readonly string[] = ['text/html', 'application/xhtml+xml'];

const HTTPS_PROTOCOL = 'https:';

const HTTP_PROTOCOL = 'http:';

const PLAIN_ENCODING = 'identity';

const CHARSET_PATTERN = /charset\s*=\s*"?([^";\s]+)/i;

const EMPTY_BODY = Buffer.alloc(0);

export class LinkFetcher {

    public static page(Url: URL): Promise<Either<LinkFailure, LinkContent>> {

        return this.fetchContent(Url, { MaxBytes: LINK_FETCH.pageMaxBytes, Accepts: (sMime) => HTML_MIME_TYPES.includes(sMime) });

    }


    /** Imagem só nos formatos que o ImageProcessor recodifica; SVG fica de fora. */
    public static image(Url: URL): Promise<Either<LinkFailure, LinkContent>> {

        return this.fetchContent(Url, { MaxBytes: LINK_FETCH.imageMaxBytes, Accepts: (sMime) => IMAGE_FORMATS[sMime] !== undefined });

    }


    private static async fetchContent(Url: URL, Options: Accepted): Promise<Either<LinkFailure, LinkContent>> {

        const oSignal = AbortSignal.timeout(LINK_FETCH.timeoutMillis);
        let oCurrent = Url;

        for (let iHop = 0; iHop <= LINK_FETCH.maxRedirects; iHop += 1) {

            const oHop = await this.hop(oCurrent, Options, oSignal);

            if (oHop.isLeft()) {
                return left(oHop.value);
            }

            if ('Content' in oHop.value) {
                return right(oHop.value.Content);
            }

            oCurrent = oHop.value.Redirect;

        }

        return left('failed');

    }


    private static async hop(Url: URL, Options: Accepted, Signal: AbortSignal): Promise<Either<LinkFailure, Hop>> {

        const oAllowed = LinkUrl.parse(Url.href);

        if (!oAllowed) {
            return left('blocked');
        }

        const oAddress = await this.addressOf(oAllowed, Signal);

        if (oAddress.isLeft()) {
            return left(oAddress.value);
        }

        const oReply = await this.send(oAllowed, oAddress.value, Options, Signal);

        if (oReply.isLeft()) {
            return left(oReply.value);
        }

        return this.replyHop(oAllowed, oReply.value);

    }


    private static replyHop(Url: URL, Reply: RawReply): Either<LinkFailure, Hop> {

        if (Reply.Location) {
            return this.redirectOf(Url, Reply.Location);
        }

        return right({ Content: { MimeType: Reply.MimeType, Charset: Reply.Charset, Body: Reply.Body, Url } });

    }


    /** Redirect de https para http é recusado: rebaixaria a conexão sem aviso. */
    private static redirectOf(Url: URL, Location: string): Either<LinkFailure, Hop> {

        try {

            const oNext = new URL(Location, Url);

            if (Url.protocol === HTTPS_PROTOCOL && oNext.protocol === HTTP_PROTOCOL) {
                return left('blocked');
            }

            return right({ Redirect: oNext });

        } catch {
            return left('failed');
        }

    }


    /** Resolve o host e recusa se QUALQUER endereço for proibido; a conexão usa o IP validado (sem nova consulta DNS). */
    private static async addressOf(Url: URL, Signal: AbortSignal): Promise<Either<LinkFailure, string>> {

        const sHost = this.bareHostname(Url);

        if (LinkAddress.isBlockedHostname(sHost)) {
            return left('blocked');
        }

        if (net.isIP(sHost)) {
            return LinkAddress.isBlocked(sHost) ? left('blocked') : right(sHost);
        }

        try {

            const aAddresses = await this.lookupWithin(sHost, Signal);

            if (!aAddresses.length) {
                return left('failed');
            }

            return aAddresses.some((oAddress) => LinkAddress.isBlocked(oAddress.address))
                ? left('blocked')
                : right(aAddresses[0].address);

        } catch {
            return left('failed');
        }

    }


    /** O lookup do sistema não tem timeout próprio: a corrida com o abort do fetch limita o tempo total. */
    private static lookupWithin(Host: string, Signal: AbortSignal): Promise<dns.LookupAddress[]> {

        const oAborted = new Promise<never>((_resolve, reject) => {

            if (Signal.aborted) {
                reject(new Error('aborted'));
                return;
            }

            Signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });

        });

        return Promise.race([dns.promises.lookup(Host, { all: true, verbatim: true }), oAborted]);

    }


    private static send(Url: URL, Address: string, Options: Accepted, Signal: AbortSignal): Promise<Either<LinkFailure, RawReply>> {

        const sHost = this.bareHostname(Url);
        const oRequestOptions: https.RequestOptions = {
            hostname: Address,
            port: Url.port || (Url.protocol === HTTPS_PROTOCOL ? 443 : 80),
            path: `${Url.pathname}${Url.search}`,
            method: 'GET',
            agent: false,
            signal: Signal,
            ...(net.isIP(sHost) ? {} : { servername: sHost }),
            headers: {
                Host: Url.host,
                'User-Agent': LINK_FETCH.userAgent,
                Accept: 'text/html,application/xhtml+xml,image/*;q=0.8',
                'Accept-Encoding': PLAIN_ENCODING
            }
        };

        return new Promise((resolve) => {

            const fOnResponse = (oResponse: IncomingMessage): void => this.collect(oResponse, Options, resolve);
            const oRequest = Url.protocol === HTTPS_PROTOCOL ? https.request(oRequestOptions, fOnResponse) : http.request(oRequestOptions, fOnResponse);

            oRequest.on('error', () => resolve(left('failed')));
            oRequest.end();

        });

    }


    /** Cabeçalhos primeiro: status, tipo e codificação são checados antes de ler qualquer byte do corpo. */
    private static collect(Response: IncomingMessage, Options: Accepted, Resolve: (Value: Either<LinkFailure, RawReply>) => void): void {

        const iStatus = Response.statusCode ?? 0;
        const sLocation = Response.headers.location;
        const sContentType = Response.headers['content-type'] ?? '';
        const sMime = sContentType.split(';')[0].trim().toLowerCase();
        const sEncoding = (Response.headers['content-encoding'] ?? PLAIN_ENCODING).toLowerCase();

        if (sLocation && LINK_FETCH.redirectStatuses.some((iRedirect) => iRedirect === iStatus)) {
            Response.destroy();
            Resolve(right({ Status: iStatus, Location: sLocation, MimeType: '', Charset: null, Body: EMPTY_BODY }));
            return;
        }

        if (iStatus < 200 || iStatus > 299 || sEncoding !== PLAIN_ENCODING || !Options.Accepts(sMime)) {
            Response.destroy();
            Resolve(left('failed'));
            return;
        }

        this.readBody(Response, Options.MaxBytes, { Status: iStatus, MimeType: sMime, Charset: this.charsetOf(sContentType) }, Resolve);

    }


    private static readBody(Response: IncomingMessage, MaxBytes: number, Head: Omit<RawReply, 'Body' | 'Location'>, Resolve: (Value: Either<LinkFailure, RawReply>) => void): void {

        const aChunks: Buffer[] = [];
        let iSize = 0;

        Response.on('data', (oChunk: Buffer) => {

            iSize += oChunk.length;

            if (iSize > MaxBytes) {
                Response.destroy();
                Resolve(left('failed'));
                return;
            }

            aChunks.push(oChunk);

        });
        Response.on('end', () => Resolve(right({ ...Head, Body: Buffer.concat(aChunks) })));
        Response.on('close', () => Resolve(left('failed')));
        Response.on('error', () => Resolve(left('failed')));

    }


    private static charsetOf(ContentType: string): string | null {

        return CHARSET_PATTERN.exec(ContentType)?.[1] ?? null;

    }


    private static bareHostname(Url: URL): string {

        return Url.hostname.replace(/^\[|\]$/g, '');

    }

}
