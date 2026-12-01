namespace apps.dflc.resenha.entities;

using {
    cuid,
    managed
} from '@sap/cds/common';
using { apps.dflc.resenha.entities.MessageKind } from '../types/enums';
using { apps.dflc.resenha.entities.Users } from './users';
using { apps.dflc.resenha.entities.Conversations } from './conversations';
using { apps.dflc.resenha.entities.LinkPreviews } from './link-previews';

entity Messages : cuid, managed {
    Conversation : Association to Conversations @mandatory;
    Sender       : Association to Users;
    Kind         : MessageKind default 'Text';
    Text         : String(4000);
    ReplyTo      : Association to Messages;
    IsViewOnce   : Boolean default false;
    IsForwarded  : Boolean default false;
    EditedAt     : Timestamp;
    DeletedAt    : Timestamp;
    SystemKey    : String(40);
    SystemArgs   : String(1000);
    PinnedAt     : Timestamp;
    PinnedBy     : Association to Users;
    LinkPreview  : Association to LinkPreviews;
    LinkPreviewDisabled : Boolean default false;
    Attachment   : Composition of one MessageAttachments
                       on Attachment.Message = $self;
    Reactions    : Composition of many MessageReactions
                       on Reactions.Message = $self;
    ReactionCounts : Association to many MessageReactionCounts
                         on ReactionCounts.Message_ID = $self.ID;
    Views        : Composition of many MessageViews
                       on Views.Message = $self;
    Mentions     : Composition of many MessageMentions
                       on Mentions.Message = $self;
    MentionsAll  : Boolean default false;
}

/**
 * Quem foi mencionado (@usuario) numa mensagem. @todos fica só em Messages.MentionsAll.
 */
@assert.unique: {Mention: [
    Message,
    User
]}
entity MessageMentions : cuid {
    Message : Association to Messages @mandatory;
    User    : Association to Users @mandatory;
}

/**
 * Upload de mídia. Nasce sem Message (upload pendente) e só vira anexo quando uma mensagem o referencia.
 */
entity MessageAttachments : cuid, managed {
    Message           : Association to Messages;
    Conversation      : Association to Conversations @mandatory;
    Uploader          : Association to Users @mandatory;
    Kind              : MessageKind;
    Content           : LargeBinary @Core.MediaType: MimeType @Core.ContentDisposition.Filename: FileName;
    MimeType          : String(100) @Core.IsMediaType;
    FileName          : String(255);
    Size              : Integer;
    DurationSeconds   : Integer;
    Width             : Integer;
    Height            : Integer;
    Thumbnail         : LargeBinary @Core.MediaType: ThumbnailMimeType;
    ThumbnailMimeType : String(100) @Core.IsMediaType;
    UploadedAt        : Timestamp;
}

@assert.unique: {Reaction: [
    Message,
    User
]}
entity MessageReactions : cuid {
    Message : Association to Messages @mandatory;
    User    : Association to Users @mandatory;
    Emoji   : String(16) @mandatory;
}

/**
 * Contagem por emoji de cada mensagem; expõe só o agregado, nunca quem reagiu (isso vem de MessageReactions).
 */
entity MessageReactionCounts as select from MessageReactions {
    key Message.ID as Message_ID : UUID,
    key Emoji,
    count(*) as Count : Integer,
    Message : Association to Messages on Message.ID = Message_ID
} group by Message.ID, Emoji;

@assert.unique: {View: [
    Message,
    User
]}
entity MessageViews : cuid {
    Message  : Association to Messages @mandatory;
    User     : Association to Users @mandatory;
    OpenedAt : Timestamp @cds.on.insert: $now;
}
