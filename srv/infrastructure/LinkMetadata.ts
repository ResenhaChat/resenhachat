import { LINK_PREVIEW } from '@/constants/link-preview';
import { LinkUrl } from './LinkUrl';

export type PageMetadata = {
    Title: string | null;
    Description: string | null;
    SiteName: string | null;
    ImageUrl: string | null;
};

type Attributes = Record<string, string>;

const HEAD_MAX_CHARS = 64 * 1024;

const HEAD_END_PATTERN = /<\/head>/i;

const META_TAG_PATTERN = /<meta\b[^<>]*>/gi;

const ATTRIBUTE_PATTERN = /([a-zA-Z:_-]{1,64})\s{0,16}=\s{0,16}(?:"([^"]{0,2048})"|'([^']{0,2048})')/g;

const TITLE_TAG_PATTERN = /<title\b[^<>]*>([^<]*)<\/title>/i;

const CHARSET_PATTERN = /charset\s{0,8}=\s{0,8}["']?\s{0,8}([a-zA-Z0-9_-]{2,40})/i;

const SNIFF_BYTES = 2048;

const ENTITY_PATTERN = /&(amp|lt|gt|quot|apos|nbsp|#\d+|#x[0-9a-f]+);/gi;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' '
};

const WHITESPACE_PATTERN = /\s+/g;

export class LinkMetadata {

    /** Texto do corpo: charset do cabeçalho, senão o de <meta charset>, senão utf-8. */
    public static decode(Body: Buffer, HeaderCharset: string | null): string {

        const sCharset = HeaderCharset ?? this.metaCharsetOf(Body);

        try {
            return new TextDecoder(sCharset ?? 'utf-8').decode(Body);
        } catch {
            return new TextDecoder('utf-8').decode(Body);
        }

    }


    public static parse(Html: string, BaseUrl: URL): PageMetadata {

        const sHead = this.headOf(Html);
        const oMeta = this.metaTagsOf(sHead);

        return {
            Title: this.textOf(oMeta.get('og:title') ?? oMeta.get('twitter:title') ?? this.titleTagOf(sHead), LINK_PREVIEW.titleMaxLength),
            Description: this.textOf(oMeta.get('og:description') ?? oMeta.get('twitter:description') ?? oMeta.get('description'), LINK_PREVIEW.descriptionMaxLength),
            SiteName: this.textOf(oMeta.get('og:site_name'), LINK_PREVIEW.siteNameMaxLength),
            ImageUrl: this.absoluteUrlOf(oMeta.get('og:image') ?? oMeta.get('twitter:image'), BaseUrl)
        };

    }


    private static metaCharsetOf(Body: Buffer): string | null {

        return CHARSET_PATTERN.exec(Body.subarray(0, SNIFF_BYTES).toString('latin1'))?.[1] ?? null;

    }


    private static headOf(Html: string): string {

        const iHeadEnd = Html.search(HEAD_END_PATTERN);

        return Html.slice(0, iHeadEnd >= 0 ? Math.min(iHeadEnd, HEAD_MAX_CHARS) : HEAD_MAX_CHARS);

    }


    private static metaTagsOf(Head: string): Map<string, string> {

        const oTags = new Map<string, string>();

        for (const aTag of Head.matchAll(META_TAG_PATTERN)) {

            const oAttributes = this.attributesOf(aTag[0]);
            const sKey = (oAttributes.property ?? oAttributes.name ?? '').toLowerCase();

            if (sKey && oAttributes.content !== undefined && !oTags.has(sKey)) {
                oTags.set(sKey, oAttributes.content);
            }

        }

        return oTags;

    }


    private static attributesOf(Tag: string): Attributes {

        const oAttributes: Attributes = {};

        for (const aPair of Tag.matchAll(ATTRIBUTE_PATTERN)) {
            oAttributes[aPair[1].toLowerCase()] = aPair[2] ?? aPair[3] ?? '';
        }

        return oAttributes;

    }


    private static titleTagOf(Head: string): string | undefined {

        return TITLE_TAG_PATTERN.exec(Head)?.[1];

    }


    private static textOf(Raw: string | undefined, MaxLength: number): string | null {

        const sText = this.decodeEntities(Raw ?? '').replace(WHITESPACE_PATTERN, ' ').trim();

        return sText ? sText.slice(0, MaxLength) : null;

    }


    private static absoluteUrlOf(Raw: string | undefined, BaseUrl: URL): string | null {

        if (!Raw) {
            return null;
        }

        try {
            return LinkUrl.parse(new URL(this.decodeEntities(Raw), BaseUrl).href)?.href ?? null;
        } catch {
            return null;
        }

    }


    private static decodeEntities(Text: string): string {

        return Text.replace(ENTITY_PATTERN, (_sMatch: string, sEntity: string) => this.entityValue(sEntity));

    }


    private static entityValue(Entity: string): string {

        const sLower = Entity.toLowerCase();

        if (sLower.startsWith('#x')) {
            return this.codePointValue(parseInt(sLower.slice(2), 16));
        }

        if (sLower.startsWith('#')) {
            return this.codePointValue(parseInt(sLower.slice(1), 10));
        }

        return NAMED_ENTITIES[sLower] ?? '';

    }


    private static codePointValue(iCodePoint: number): string {

        return Number.isInteger(iCodePoint) && iCodePoint >= 0 && iCodePoint <= 0x10ffff ? String.fromCodePoint(iCodePoint) : '';

    }

}
