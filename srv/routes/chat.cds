using {apps.dflc.resenha.entities as entities} from '../../db/entities';

@path    : '/service/Chat'
@requires: 'authenticated-user'
service ChatService {

    @readonly
    entity People        as
        projection on entities.Users {
            ID,
            DisplayName,
            Username,
            About,
            Avatar,
            AvatarMimeType,
            AvatarVersion,
            LastSeenAt,
            virtual IsOnline : Boolean
        };

    @restrict: [{
        grant: [
            'READ',
            'UPDATE'
        ],
        where: 'ID = $user'
    }]
    entity Me            as
        projection on entities.Users {
            ID,
            Email @readonly,
            DisplayName,
            Username @readonly,
            About,
            Avatar,
            AvatarMimeType @readonly,
            AvatarVersion @readonly,
            LastSeenAt @readonly,
            Settings @(readonly) : redirected to MySettings
        };

    @restrict: [{
        grant: [
            'READ',
            'UPDATE'
        ],
        where: 'User.ID = $user'
    }]
    entity MySettings    as
        projection on entities.UserSettings {
            *,
            User @(readonly) : redirected to Me
        };

    @restrict: [
        {
            grant: 'READ',
            where: 'exists Members[User.ID = $user]'
        },
        {
            grant: 'UPDATE',
            where: 'exists Members[User.ID = $user and (Role = ''Owner'' or Role = ''Admin'')]'
        }
    ]
    /** $expand=Messages nao aplica o restrict nem o after READ de Messages: a leitura de mensagens so pela navegacao. */
    @Capabilities.ExpandRestrictions.NonExpandableProperties: [Messages]
    entity Conversations as
        projection on entities.Conversations {
            ID,
            Kind @readonly,
            Name,
            Description,
            Avatar,
            AvatarMimeType @readonly,
            AvatarVersion @readonly,
            IsPublic,
            OnlyAdminsCanPost,
            LastMessageAt @readonly,
            LastMessage @readonly,
            createdAt @readonly,
            createdBy @readonly,
            modifiedAt @readonly,
            modifiedBy @readonly,
            Members @(readonly) : redirected to Members,
            Messages @(readonly) : redirected to Messages,
            virtual UnreadCount : Integer,
            virtual UnreadMentionCount : Integer,
            virtual Title : String(80),
            virtual DirectPeer_ID : UUID,
            virtual DirectPeerHasAvatar : Boolean,
            virtual DirectPeerAvatarVersion : Integer,
            virtual MemberCount : Integer,
            virtual MyRole : String(10)
        };

    @restrict: [
        {
            grant: 'READ',
            where: 'exists Conversation.Members[User.ID = $user]'
        },
        {
            grant: 'UPDATE',
            where: 'User.ID = $user'
        }
    ]
    entity Members       as
        projection on entities.ConversationMembers {
            ID @readonly,
            Conversation : redirected to Conversations,
            User : redirected to People,
            Role @readonly,
            JoinedAt @readonly,
            MutedUntil,
            IsPinned,
            IsArchived,
            virtual UnreadCount : Integer,
            virtual UnreadMentionCount : Integer,
            virtual Title : String(80),
            virtual DirectPeer_ID : UUID
        };

    @readonly
    entity PublicChannels as
        projection on entities.Conversations {
            ID,
            Name,
            Description,
            Avatar,
            AvatarMimeType,
            AvatarVersion,
            LastMessageAt,
            virtual MemberCount : Integer,
            virtual IsMember : Boolean
        }
        where Kind = 'Channel' and IsPublic = true;

    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'exists Conversation.Members[User.ID = $user and (Role = ''Owner'' or Role = ''Admin'')]'
    }]
    entity GroupInvites  as
        projection on entities.GroupInvites {
            ID,
            Conversation : redirected to Conversations,
            ExpiresAt,
            MaxUses,
            UseCount,
            RevokedAt,
            LastUsedAt,
            createdAt
        };

    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'exists Conversation.Members[User.ID = $user]'
    }]
    entity Messages      as
        projection on entities.Messages {
            *,
            Conversation : redirected to Conversations,
            Sender       : redirected to People,
            ReplyTo      : redirected to Messages,
            Attachment   : redirected to Attachments,
            ReactionCounts : redirected to ReactionCounts,
            PinnedBy     : redirected to People,
            LinkPreview  : redirected to LinkPreviews,
            virtual ViewedByMe : Boolean,
            virtual ViewCount  : Integer,
            virtual IsExpired  : Boolean,
            virtual CanEdit    : Boolean,
            virtual CanDelete  : Boolean,
            virtual MyReaction : String(16),
            virtual ReceiptStatus : String(10),
            virtual MentionsMe : Boolean,
            virtual ConversationTitle : String(80),
            virtual CanPin    : Boolean
        } excluding {
            Reactions,
            Views,
            Mentions,
            SystemKey,
            SystemArgs
        };

    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'Message_ID in (select m.ID from apps.dflc.resenha.entities.Messages as m where exists m.Conversation.Members[User.ID = $user])'
    }]
    entity ReactionCounts as
        projection on entities.MessageReactionCounts {
            Message_ID,
            Emoji,
            Count
        };

    /** Quem reagiu, com o nome de quem reagiu; a contagem por emoji está em ReactionCounts. */
    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'Message_ID in (select m.ID from apps.dflc.resenha.entities.Messages as m where exists m.Conversation.Members[User.ID = $user])'
    }]
    entity Reactions as
        projection on entities.MessageReactions {
            ID,
            Emoji,
            Message.ID as Message_ID,
            User : redirected to People
        };

    /** Uploads ainda não enviados: só o dono lê e grava os streams Content e Thumbnail. */
    @restrict: [
        {
            grant: 'READ',
            where: 'Uploader.ID = $user and Message.ID is null'
        },
        {
            grant: 'UPDATE',
            where: 'Uploader.ID = $user and Message.ID is null'
        }
    ]
    entity Uploads       as
        projection on entities.MessageAttachments {
            ID @readonly,
            Message @(readonly) : redirected to Messages,
            Uploader @(readonly) : redirected to People,
            Kind @readonly,
            MimeType @readonly,
            FileName @readonly,
            Size @readonly,
            Width @readonly,
            Height @readonly,
            DurationSeconds @readonly,
            Content,
            Thumbnail,
            ThumbnailMimeType @readonly,
            UploadedAt @readonly
        };

    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'exists Message.Conversation.Members[User.ID = $user]'
    }]
    entity Attachments   as
        projection on entities.MessageAttachments {
            ID,
            Message : redirected to Messages,
            Kind,
            MimeType,
            FileName,
            Size,
            Width,
            Height,
            DurationSeconds,
            Content,
            Thumbnail,
            ThumbnailMimeType
        };

    /** Prévia de link: quem pediu a prévia (PreviewLink ou envio) lê; quem tem mensagem visível com ela também. O stream Image segue a mesma regra. */
    @readonly
    @restrict: [{
        grant: 'READ',
        where: 'ID in (select r.Preview_ID from apps.dflc.resenha.entities.LinkPreviewRequests as r where r.User_ID = $user) or ID in (select m.LinkPreview_ID from apps.dflc.resenha.entities.Messages as m where m.DeletedAt is null and m.LinkPreview_ID is not null and exists m.Conversation.Members[User.ID = $user])'
    }]
    entity LinkPreviews  as
        projection on entities.LinkPreviews {
            ID,
            Url,
            Title,
            Description,
            SiteName,
            Image,
            ImageMimeType,
            Status,
            (case when ImageMimeType is not null then true else false end) as HasImage : Boolean
        };

    action CreateUpload(Conversation_ID: UUID, Kind: String(10), MimeType: String(100), FileName: String(255), Size: Integer, Width: Integer, Height: Integer, DurationSeconds: Integer) returns Uploads;
    action SendMessage(Conversation_ID: UUID, Text: String(4000), ReplyTo_ID: UUID, Upload_ID: UUID, IsViewOnce: Boolean, LinkPreview: Boolean) returns Messages;
    action PinMessage(Message_ID: UUID) returns Messages;
    action UnpinMessage(Message_ID: UUID) returns Messages;
    action RemoveLinkPreview(Message_ID: UUID) returns Messages;
    function PreviewLink(Url: String(2000)) returns LinkPreviews;
    action EditMessage(Message_ID: UUID, Text: String(4000)) returns Messages;
    action DeleteMessage(Message_ID: UUID) returns Messages;
    action ForwardMessage(Message_ID: UUID, ConversationIds: many UUID) returns Integer;
    action SetReaction(Message_ID: UUID, Emoji: String(16)) returns Messages;
    function MessageReceipts(Message_ID: UUID) returns entities.MessageReceiptsResult;
    /** Quantas mensagens da mesma conversa são mais novas que esta (0 = a última); a lista do front carrega até ela. */
    function MessageOffset(Message_ID: UUID) returns Integer;
    action MarkAsRead(Conversation_ID: UUID);
    action StartDirect(User_ID: UUID) returns Conversations;
    action CreateConversation(Kind: String(10), Name: String(80), Description: String(500), MemberIds: many UUID, IsPublic: Boolean, OnlyAdminsCanPost: Boolean) returns Conversations;
    action AddMembers(Conversation_ID: UUID, UserIds: many UUID);
    action RemoveMember(Conversation_ID: UUID, User_ID: UUID);
    action SetMemberRole(Conversation_ID: UUID, User_ID: UUID, Role: String(10));
    action LeaveConversation(Conversation_ID: UUID);
    action JoinChannel(Conversation_ID: UUID) returns Conversations;
    action   CreateGroupInvite(Conversation_ID: UUID, ExpiresInHours: Integer, MaxUses: Integer) returns entities.GroupInviteCreated;
    function PreviewGroupInvite(Token: String(100)) returns entities.GroupInvitePreview;
    action   AcceptGroupInvite(Token: String(100)) returns Conversations;
    action   RevokeGroupInvite(Invite_ID: UUID);

    function PushPublicKey() returns String(500);
    action   SubscribePush(Endpoint: String(500), P256dh: String(200), Auth: String(100), UserAgent: String(255));
    action   UnsubscribePush(Endpoint: String(500));
    action   SendPushTest();

}
