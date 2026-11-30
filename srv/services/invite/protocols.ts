import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { Conversation } from '@models/ChatService';
import { GroupInviteCreated, GroupInvitePreview } from '@models/apps/dflc/resenha/entities';
import { AbstractError } from '@/errors';
import { GroupInviteModel } from '@/models/group-invite';
import { BaseService } from '../base';

export type CreateGroupInviteInput = {
    Conversation_ID?: string;
    ExpiresInHours?: number;
    MaxUses?: number;
};

export type PreviewGroupInviteInput = {
    Token?: string;
};

export type AcceptGroupInviteInput = {
    Token?: string;
};

export type RevokeGroupInviteInput = {
    Invite_ID?: string;
};

export interface InviteService extends BaseService<GroupInviteModel> {
    createInvite(UserId: string, Input: CreateGroupInviteInput, Request: Request): Promise<Either<AbstractError, GroupInviteCreated>>;
    previewInvite(UserId: string, Input: PreviewGroupInviteInput): Promise<Either<AbstractError, GroupInvitePreview>>;
    acceptInvite(UserId: string, Input: AcceptGroupInviteInput, Request: Request): Promise<Either<AbstractError, Conversation>>;
    revokeInvite(UserId: string, Input: RevokeGroupInviteInput): Promise<Either<AbstractError, boolean>>;
}
