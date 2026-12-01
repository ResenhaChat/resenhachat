import { createHash } from 'node:crypto';
import { LINK_ALLOWED_PORTS, LINK_PREVIEW } from '@/constants/link-preview';
import { LinkAddress } from './LinkAddress';

const URL_IN_TEXT_PATTERN = /https?:\/\/[^\s<>"']+/i;

const TRAILING_PUNCTUATION_PATTERN = /[.,;:!?)\]}]+$/;

const ALLOWED_PROTOCOLS: readonly string[] = ['http:', 'https:'];

const HASH_UUID_PATTERN = /^(.{8})(.{4}).(.{3}).(.{3})(.{12})/;

export class LinkUrl {

    /** Primeira URL http(s) do texto, já normalizada; null quando não há link válido. */
    public static firstIn(Text: string): string | null {

        const aMatch = URL_IN_TEXT_PATTERN.exec(Text ?? '');

        if (!aMatch) {
            return null;
        }

        return this.parse(aMatch[0].replace(TRAILING_PUNCTUATION_PATTERN, ''))?.href ?? null;

    }


    /** Valida a sintaxe (http/https, sem credenciais, porta padrão, tamanho) e devolve a URL sem fragmento. */
    public static parse(Raw: string): URL | null {

        if (!Raw || Raw.length > LINK_PREVIEW.maxUrlLength) {
            return null;
        }

        const oUrl = this.tryParse(Raw);

        if (!oUrl || !ALLOWED_PROTOCOLS.includes(oUrl.protocol) || oUrl.username || oUrl.password || !oUrl.hostname) {
            return null;
        }

        if (!this.isAllowedPort(oUrl)) {
            return null;
        }

        oUrl.hash = '';

        return oUrl.href.length <= LINK_PREVIEW.maxUrlLength ? oUrl : null;

    }


    public static hashOf(Href: string): string {

        return createHash('sha256').update(Href).digest('hex');

    }


    /** ID determinístico (formato UUID v4) a partir do hash: duas gravações da mesma URL caem na mesma linha. */
    public static idOf(Href: string): string {

        const aParts = HASH_UUID_PATTERN.exec(this.hashOf(Href));

        return aParts ? `${aParts[1]}-${aParts[2]}-4${aParts[3]}-8${aParts[4]}-${aParts[5]}` : '';

    }


    private static tryParse(Raw: string): URL | null {

        try {
            return new URL(Raw);
        } catch {
            return null;
        }

    }


    /** Porta extra só para host de loopback e só com a flag de teste; para host público, só 80 e 443. */
    private static isAllowedPort(Url: URL): boolean {

        if (!Url.port) {
            return true;
        }

        return LINK_ALLOWED_PORTS.includes(Url.port) || (LinkAddress.isLoopbackAllowed() && LinkAddress.isLoopbackHost(Url.hostname));

    }

}
