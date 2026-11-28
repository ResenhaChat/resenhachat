const EBML_SIGNATURE = [0x1a, 0x45, 0xdf, 0xa3];

const OGG_SIGNATURE = 'OggS';

const ID3_SIGNATURE = 'ID3';

const MP4_BRAND_OFFSET = 4;

const MPEG_SYNC_BYTE = 0xff;

const MPEG_SYNC_MASK = 0xe0;

type SignatureCheck = (Content: Buffer) => boolean;

const AUDIO_CHECKS: Readonly<Record<string, SignatureCheck>> = {
    'audio/webm': (Content) => startsWithBytes(Content, EBML_SIGNATURE),
    'audio/ogg': (Content) => startsWithText(Content, OGG_SIGNATURE),
    'audio/mp4': (Content) => hasMp4Brand(Content),
    'audio/mpeg': (Content) => startsWithText(Content, ID3_SIGNATURE) || startsWithMpegFrame(Content)
};

export class MediaSignature {

    public static isVideo(Content: Buffer, MimeType: string): boolean {

        if (MimeType === 'video/webm') {
            return startsWithBytes(Content, EBML_SIGNATURE);
        }

        return hasMp4Brand(Content);

    }


    public static isAudio(Content: Buffer, MimeType: string): boolean {

        const fCheck = AUDIO_CHECKS[MimeType];

        return fCheck !== undefined && fCheck(Content);

    }

}


function startsWithBytes(Content: Buffer, Bytes: number[]): boolean {

    return Content.subarray(0, Bytes.length).equals(Buffer.from(Bytes));

}


function startsWithText(Content: Buffer, Text: string): boolean {

    return Content.subarray(0, Text.length).toString('ascii') === Text;

}


function hasMp4Brand(Content: Buffer): boolean {

    return Content.subarray(MP4_BRAND_OFFSET, MP4_BRAND_OFFSET + 4).toString('ascii') === 'ftyp';

}


function startsWithMpegFrame(Content: Buffer): boolean {

    return Content[0] === MPEG_SYNC_BYTE && ((Content[1] ?? 0) & MPEG_SYNC_MASK) === MPEG_SYNC_MASK;

}
