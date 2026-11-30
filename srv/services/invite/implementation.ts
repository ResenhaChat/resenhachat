import { createHash, randomBytes } from 'node:crypto';
import { Request } from '@sap/cds';
import { Either, left, right } from '@sweet-monads/either';
import { Conversation } from '@models/ChatService';
import { GroupInviteCreated, GroupInvitePreview, GroupInviteStatus } from '@models/apps/dflc/resenha/entities';
import { AbstractError, NotFoundError, PermissionDenied, ValidationError } from '@/errors';
import { INVITE_LIMITS } from '@/constants/invites';
import { MEMBER_ROLES } from '@/constants/members';
import { ConversationModel } from '@/models/conversation';
import { ConversationMemberModel } from '@/models/conversation-member';
import { GroupInviteModel } from '@/models/group-invite';
import { GroupInviteRepository } from '@/repositories/group-invite';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { AccessService } from '@/services/access';
import { SystemMessageService } from '@/services/system-message';
import { RealtimeHub } from '@/realtime/hub';
import { AcceptGroupInviteInput, CreateGroupInviteInput, InviteService, PreviewGroupInviteInput, RevokeGroupInviteInput } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type InviteOptions = {
    ExpiresInHours: number;
    MaxUses: number;
};

const MILLISECONDS_PER_HOUR = 3_600_000;

export class InviteServiceImplementation extends BaseServiceImplementation<GroupInviteModel> implements InviteService {

    constructor(
        private readonly Invites: GroupInviteRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Access: AccessService,
        private readonly SystemMessages: SystemMessageService,
        private readonly Hub: RealtimeHub
    ) {

        super();

    }


    public async createInvite(UserId: string, Input: CreateGroupInviteInput, Request: Request): Promise<Either<AbstractError, GroupInviteCreated>> {

        const oValidation = this.validateCreate(Input);

        if (oValidation.isLeft()) {
            return left(oValidation.value);
        }

        return this.execute(async () => {

            const sConversationId = Input.Conversation_ID as string;
            const oAccess = await this.Access.requireMember(sConversationId, UserId);

            if (oAccess.isLeft()) {
                return left(oAccess.value);
            }

            if (oAccess.value.Conversation.Kind !== 'Group') {
                return left(new ValidationError('error.inviteNotGroup'));
            }

            if (!oAccess.value.Actor.CanManage) {
                return left(new PermissionDenied('error.onlyAdminsCanManage'));
            }

            const sNow = new Date().toISOString();
            const iActive = await this.Invites.countActiveByConversationId(sConversationId, sNow);

            if (iActive >= INVITE_LIMITS.maxActivePerGroup) {
                return left(new ValidationError('error.inviteLimitReached'));
            }

            const oOptions = oValidation.value;
            const sToken = randomBytes(32).toString('base64url');
            const sExpiresAt = new Date(Date.now() + oOptions.ExpiresInHours * MILLISECONDS_PER_HOUR).toISOString();
            const oInvite = GroupInviteModel.with({
                Id: this.generateUUID(),
                ConversationId: sConversationId,
                TokenHash: this.hashToken(sToken),
                ExpiresAt: sExpiresAt,
                MaxUses: oOptions.MaxUses,
                UseCount: 0
            });

            await this.Invites.create(oInvite);

            return right({ ID: oInvite.Id, Token: sToken, ExpiresAt: sExpiresAt, MaxUses: oOptions.MaxUses });

        });

    }


    public async previewInvite(UserId: string, Input: PreviewGroupInviteInput): Promise<Either<AbstractError, GroupInvitePreview>> {

        if (this.isBlank(Input.Token)) {
            return right(this.invalidPreview());
        }

        return this.execute(async () => {

            const oInvite = await this.Invites.findByTokenHash(this.hashToken(Input.Token as string));

            if (!oInvite) {
                return right(this.invalidPreview());
            }

            const oConversation = await this.Access.findConversation(oInvite.ConversationId);

            if (oConversation.isLeft()) {
                return right(this.invalidPreview());
            }

            const oModel = oConversation.value;

            if (oModel.Kind !== 'Group') {
                return right(this.invalidPreview());
            }

            const oMembership = await this.Members.findMembership(oModel.Id, UserId);
            const oCounts = await this.Members.countByConversationIds([oModel.Id]);

            return right(this.buildPreview(oModel, oInvite, !!oMembership, oCounts.get(oModel.Id) ?? 0));

        });

    }


    public async acceptInvite(UserId: string, Input: AcceptGroupInviteInput, Request: Request): Promise<Either<AbstractError, Conversation>> {

        if (this.isBlank(Input.Token)) {
            return left(new ValidationError('error.inviteInvalid'));
        }

        return this.execute(async () => {

            const oInvite = await this.Invites.findByTokenHash(this.hashToken(Input.Token as string));

            if (!oInvite) {
                return left(new NotFoundError('error.inviteInvalid'));
            }

            const oConversation = await this.Access.findConversation(oInvite.ConversationId);

            if (oConversation.isLeft()) {
                return left(oConversation.value);
            }

            const oModel = oConversation.value;

            if (oModel.Kind !== 'Group') {
                return left(new ValidationError('error.inviteNotGroup'));
            }

            const oExisting = await this.Members.findMembership(oModel.Id, UserId);

            if (oExisting) {
                return right(oModel.toResponse() as Conversation);
            }

            const oStatus = this.acceptanceError(oInvite);

            if (oStatus.isLeft()) {
                return left(oStatus.value);
            }

            const sNow = new Date().toISOString();
            const iAffected = await this.Invites.incrementUse(oInvite.Id, sNow, oInvite.MaxUses);

            if (iAffected === 0) {
                const oFresh = await this.Invites.findById(oInvite.Id);
                const oError = this.acceptanceError(oFresh ?? oInvite);

                return left(oError.isLeft() ? oError.value : new ValidationError('error.inviteExhausted'));
            }

            const aAdded = await this.Members.addMissing([
                ConversationMemberModel.joining(this.generateUUID(), oModel.Id, UserId, MEMBER_ROLES.Member, sNow)
            ]);

            if (!aAdded.length) {
                await this.Invites.decrementUse(oInvite.Id);

                return right(oModel.toResponse() as Conversation);
            }

            await this.SystemMessages.announce(Request, oModel.Id, { Key: 'system.inviteJoined', ActorId: UserId });
            await this.publishJoined(Request, oModel.Id, UserId);

            return right(oModel.toResponse() as Conversation);

        });

    }


    public async revokeInvite(UserId: string, Input: RevokeGroupInviteInput): Promise<Either<AbstractError, boolean>> {

        if (this.isBlank(Input.Invite_ID)) {
            return left(new ValidationError('error.inviteRequired'));
        }

        return this.execute(async () => {

            const oInvite = await this.Invites.findById(Input.Invite_ID as string);

            if (!oInvite) {
                return left(new NotFoundError('error.inviteNotFound'));
            }

            const oAccess = await this.Access.requireMember(oInvite.ConversationId, UserId);

            if (oAccess.isLeft()) {
                return left(oAccess.value);
            }

            if (!oAccess.value.Actor.CanManage) {
                return left(new PermissionDenied('error.onlyAdminsCanManage'));
            }

            await this.Invites.revoke(oInvite.Id, new Date().toISOString());

            return right(true);

        });

    }


    private validateCreate(Input: CreateGroupInviteInput): Either<AbstractError, InviteOptions> {

        if (this.isBlank(Input.Conversation_ID)) {
            return left(new ValidationError('error.conversationRequired'));
        }

        const oExpiration = this.expirationOf(Input.ExpiresInHours);

        if (oExpiration.isLeft()) {
            return left(oExpiration.value);
        }

        const oMaxUses = this.maxUsesOf(Input.MaxUses);

        if (oMaxUses.isLeft()) {
            return left(oMaxUses.value);
        }

        return right({ ExpiresInHours: oExpiration.value, MaxUses: oMaxUses.value });

    }


    private expirationOf(Hours?: number | null): Either<AbstractError, number> {

        if (Hours === undefined || Hours === null) {
            return right(INVITE_LIMITS.defaultExpiresInHours);
        }

        if (!Number.isInteger(Hours) || Hours < 1 || Hours > INVITE_LIMITS.maxExpiresInHours) {
            return left(new ValidationError('error.inviteExpirationInvalid'));
        }

        return right(Hours);

    }


    private maxUsesOf(MaxUses?: number | null): Either<AbstractError, number> {

        if (MaxUses === undefined || MaxUses === null) {
            return right(0);
        }

        if (!Number.isInteger(MaxUses) || MaxUses < 0 || MaxUses > INVITE_LIMITS.maxUses) {
            return left(new ValidationError('error.inviteMaxUsesInvalid'));
        }

        return right(MaxUses);

    }


    private acceptanceError(Invite: GroupInviteModel): Either<AbstractError, boolean> {

        if (Invite.IsRevoked) {
            return left(new ValidationError('error.inviteRevoked'));
        }

        if (Invite.IsExpired) {
            return left(new ValidationError('error.inviteExpired'));
        }

        if (Invite.IsExhausted) {
            return left(new ValidationError('error.inviteExhausted'));
        }

        return right(true);

    }


    private statusOf(Invite: GroupInviteModel): GroupInviteStatus {

        if (Invite.IsRevoked) {
            return 'Revoked';
        }

        if (Invite.IsExpired) {
            return 'Expired';
        }

        if (Invite.IsExhausted) {
            return 'Exhausted';
        }

        return 'Active';

    }


    private invalidPreview(): GroupInvitePreview {

        return { Status: 'Invalid' };

    }


    private buildPreview(Conversation: ConversationModel, Invite: GroupInviteModel, IsMember: boolean, MemberCount: number): GroupInvitePreview {

        return {
            Conversation_ID: Conversation.Id,
            Kind: Conversation.Kind,
            Name: Conversation.Name,
            Description: Conversation.Description,
            AvatarMimeType: Conversation.AvatarMimeType,
            AvatarVersion: Conversation.AvatarVersion,
            MemberCount,
            IsMember,
            Status: IsMember ? 'AlreadyMember' : this.statusOf(Invite),
            ExpiresAt: Invite.ExpiresAt
        };

    }


    private hashToken(Token: string): string {

        return createHash('sha256').update(Token).digest('hex');

    }


    private async publishJoined(Request: Request, ConversationId: string, UserId: string): Promise<void> {

        const aOtherIds = (await this.Members.findUserIds(ConversationId)).filter((sId) => sId !== UserId);

        Request.on('succeeded', () => {

            this.Hub.publish([UserId], { type: 'conversation.created', payload: { ConversationId } });
            this.Hub.publish(aOtherIds, { type: 'members.changed', payload: { ConversationId } });

        });

    }

}
