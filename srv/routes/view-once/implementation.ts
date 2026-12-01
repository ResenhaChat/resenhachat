import { ApplicationService, Request } from '@sap/cds';
import { MessageModel } from '@/models/message';
import { ViewOnceController } from '@/controllers/view-once';
import { DeliveredRow, MediaDelivery } from '@/infrastructure/MediaDelivery';
import { ViewOnceRoute } from './protocols';
import { BaseRouteImplementation } from '../base/implementation';

const READ_METHOD = 'GET';

export class ViewOnceRouteImplementation extends BaseRouteImplementation<MessageModel> implements ViewOnceRoute {

    constructor(protected readonly Controller: ViewOnceController) {

        super();

    }


    /** Registrado antes do applyDelivery da media route: a view é gravada antes de qualquer byte sair. */
    public main(Service: ApplicationService): void {

        Service.after('READ', Service.entities.Attachments, (Rows: unknown, Request: Request) => this.openStreams(Rows, Request));

    }


    private async openStreams(Rows: unknown, Request: Request): Promise<void> {

        const aViewOnce = this.viewOnceRowsOf(Rows);

        if (!aViewOnce.length) {
            return;
        }

        if (MediaDelivery.httpMethod() !== READ_METHOD) {
            this.rejectOnError(Request, { status: 405, data: 'error.viewOnceMethodNotAllowed' });
        }

        for (const oRow of aViewOnce) {

            const oResult = await this.Controller.openStream(
                Request.user.id,
                String(oRow.$mediaAttachmentId),
                String(oRow.$mediaMessageId),
                String(oRow.$mediaProperty ?? ''),
                MediaDelivery.isDownload(),
                Request
            );

            this.rejectOnError(Request, oResult);

        }

    }


    private viewOnceRowsOf(Rows: unknown): DeliveredRow[] {

        const aRows = (Array.isArray(Rows) ? Rows : [Rows]) as DeliveredRow[];

        return aRows.filter((oRow) => MediaDelivery.isStreamRow(oRow) && oRow.$mediaViewOnce === true && !MediaDelivery.isDeletedRow(oRow));

    }

}
