namespace apps.dflc.resenha.entities;

type GroupInviteStatus : String(20) enum {
    Active;
    Expired;
    Revoked;
    Exhausted;
    Invalid;
    AlreadyMember;
};

type GroupInvitePreview {
    Conversation_ID : UUID;
    Kind            : String(10);
    Name            : String(80);
    Description     : String(500);
    AvatarMimeType  : String(100);
    AvatarVersion   : Integer;
    MemberCount     : Integer;
    IsMember        : Boolean;
    Status          : GroupInviteStatus;
    ExpiresAt       : Timestamp;
};

type GroupInviteCreated {
    ID        : UUID;
    Token     : String(100);
    ExpiresAt : Timestamp;
    MaxUses   : Integer;
};
