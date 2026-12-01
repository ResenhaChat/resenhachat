namespace apps.dflc.resenha.entities;

using {
    cuid,
    managed
} from '@sap/cds/common';
using { apps.dflc.resenha.entities.Users } from './users';

/**
 * Prévia de um link (título, descrição, site e imagem recodificada pelo servidor). Uma linha por URL normalizada.
 */
@assert.unique: {UrlHash: [UrlHash]}
entity LinkPreviews : cuid, managed {
    UrlHash       : String(64) @mandatory;
    Url           : String(2000) @mandatory;
    Title         : String(300);
    Description   : String(500);
    SiteName      : String(100);
    Image         : LargeBinary @Core.MediaType: ImageMimeType;
    ImageMimeType : String(100) @Core.IsMediaType;
    Status        : String(10) @mandatory @assert.range: ['Ok', 'Failed'];
    FetchedAt     : Timestamp @mandatory;
}

/**
 * Quem pediu a prévia (PreviewLink ou envio). Dá leitura da prévia a quem pediu, mesmo sem mensagem; nunca exposto no serviço.
 */
entity LinkPreviewRequests {
    key Preview     : Association to LinkPreviews;
    key User        : Association to Users;
        RequestedAt : Timestamp @mandatory;
}
