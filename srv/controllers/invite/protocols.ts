import { Request } from '@sap/cds';
import { BaseController, BaseControllerResponse } from '@/controllers/base';
import { GroupInviteModel } from '@/models/group-invite';
import {
    AcceptGroupInviteInput,
    CreateGroupInviteInput,
    PreviewGroupInviteInput,
    RevokeGroupInviteInput
} from '@/services/invite';

export interface InviteController extends BaseController<GroupInviteModel> {
    createInvite(UserId: string, Input: CreateGroupInviteInput, Request: Request): Promise<BaseControllerResponse>;
    previewInvite(UserId: string, Input: PreviewGroupInviteInput): Promise<BaseControllerResponse>;
    acceptInvite(UserId: string, Input: AcceptGroupInviteInput, Request: Request): Promise<BaseControllerResponse>;
    revokeInvite(UserId: string, Input: RevokeGroupInviteInput): Promise<BaseControllerResponse>;
}
