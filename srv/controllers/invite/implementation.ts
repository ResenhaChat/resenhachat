import { Request } from '@sap/cds';
import { BaseControllerResponse } from '@/controllers/base';
import { GroupInviteModel } from '@/models/group-invite';
import {
    AcceptGroupInviteInput,
    CreateGroupInviteInput,
    InviteService,
    PreviewGroupInviteInput,
    RevokeGroupInviteInput
} from '@/services/invite';
import { InviteController } from './protocols';
import { BaseControllerImplementation } from '../base/implementation';

export class InviteControllerImplementation extends BaseControllerImplementation<GroupInviteModel> implements InviteController {

    constructor(protected readonly Service: InviteService) {

        super();

    }


    public async createInvite(UserId: string, Input: CreateGroupInviteInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.createInvite(UserId, Input, Request), 201);

    }


    public async previewInvite(UserId: string, Input: PreviewGroupInviteInput): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.previewInvite(UserId, Input), 200);

    }


    public async acceptInvite(UserId: string, Input: AcceptGroupInviteInput, Request: Request): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.acceptInvite(UserId, Input, Request), 200);

    }


    public async revokeInvite(UserId: string, Input: RevokeGroupInviteInput): Promise<BaseControllerResponse> {

        return this.respond(await this.Service.revokeInvite(UserId, Input), 204);

    }

}
