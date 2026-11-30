import { ApplicationService, Request } from '@sap/cds';
import { InviteController } from '@/controllers/invite';
import { GroupInviteModel } from '@/models/group-invite';
import {
    AcceptGroupInviteInput,
    CreateGroupInviteInput,
    PreviewGroupInviteInput,
    RevokeGroupInviteInput
} from '@/services/invite';
import { InviteRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

export class InviteRouteImplementation extends BaseRouteImplementation<GroupInviteModel> implements InviteRoute {

    constructor(protected readonly Controller: InviteController) {

        super();

    }


    public main(Service: ApplicationService): void {

        Service.on('CreateGroupInvite', this.createInvite.bind(this));
        Service.on('PreviewGroupInvite', this.previewInvite.bind(this));
        Service.on('AcceptGroupInvite', this.acceptInvite.bind(this));
        Service.on('RevokeGroupInvite', this.revokeInvite.bind(this));

    }


    private async createInvite(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.createInvite(Request.user.id, Request.data as CreateGroupInviteInput, Request));

    }


    private async previewInvite(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.previewInvite(Request.user.id, Request.data as PreviewGroupInviteInput));

    }


    private async acceptInvite(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.acceptInvite(Request.user.id, Request.data as AcceptGroupInviteInput, Request));

    }


    private async revokeInvite(Request: Request): Promise<unknown> {

        return this.resultOf(Request, await this.Controller.revokeInvite(Request.user.id, Request.data as RevokeGroupInviteInput));

    }

}
