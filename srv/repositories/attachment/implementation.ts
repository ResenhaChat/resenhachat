import cds from '@sap/cds';
import { MessageAttachments } from '@models/apps/dflc/resenha/entities';
import { AttachmentModel } from '@/models/attachment';
import { AttachmentRepository, ViewOnceAttachment } from './protocols';
import { BaseRepositoryImplementation } from '../base/implementation';

const VIEW_ONCE_CLEARED_FIELDS = { FileName: null, Thumbnail: null, ThumbnailMimeType: null };

const CONTENT_CLEARED_FIELDS = { Content: null, Thumbnail: null, ThumbnailMimeType: null };

export class AttachmentRepositoryImplementation extends BaseRepositoryImplementation<AttachmentModel> implements AttachmentRepository {

    public async create(Attachment: AttachmentModel): Promise<void> {

        await cds.run(INSERT.into(this.getEntity()).entries(Attachment.toEntityObject()));

    }


    public async linkToMessage(Id: string, MessageId: string, ViewOnce: boolean): Promise<number> {

        const oFields = ViewOnce ? { Message_ID: MessageId, ...VIEW_ONCE_CLEARED_FIELDS } : { Message_ID: MessageId };

        return cds.run(UPDATE(this.getEntity()).set(oFields).where({ ID: Id, Message_ID: null }));

    }


    public async countPendingByUploader(UserId: string): Promise<number> {

        const oRow: { Total: number } | undefined = await cds.run(
            SELECT.one.from(this.getEntity()).columns('count(*) as Total').where({ Uploader_ID: UserId, Message_ID: null })
        );

        return Number(oRow?.Total ?? 0);

    }


    public async findByMessageId(MessageId: string): Promise<AttachmentModel | null> {

        const oRows = await cds.run(SELECT.from(this.getEntity()).columns(...this.columns()).where({ Message_ID: MessageId }));

        return this.mapResult(oRows)[0] ?? null;

    }


    public async hasContent(Id: string): Promise<boolean> {

        const oRow = await cds.run(SELECT.one.from(this.getEntity()).columns('ID').where({ ID: Id, Content: { '!=': null } }));

        return !!oRow;

    }


    public async clearContent(Id: string): Promise<void> {

        await cds.run(UPDATE(this.getEntity()).set(CONTENT_CLEARED_FIELDS).where({ ID: Id }));

    }


    public async findViewOnceWithContent(): Promise<ViewOnceAttachment[]> {

        const oRows: { ID: string; Message_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity()).columns('ID', 'Message_ID').where({ Content: { '!=': null }, 'Message.IsViewOnce': true })
        );

        return oRows.map((oRow) => ({ AttachmentId: oRow.ID, MessageId: oRow.Message_ID }));

    }


    public async findExpiredMessageIds(MessageIds: string[]): Promise<string[]> {

        if (!MessageIds.length) {
            return [];
        }

        const oRows: { Message_ID: string }[] = await cds.run(
            SELECT.from(this.getEntity()).columns('Message_ID').where({ Message_ID: { in: MessageIds }, Content: null })
        );

        return oRows.map((oRow) => oRow.Message_ID);

    }


    public async deleteOrphansCreatedBefore(CutoffIso: string): Promise<number> {

        return cds.run(DELETE.from(this.getEntity()).where({ Message_ID: null, createdAt: { '<': CutoffIso } }));

    }


    protected columns(): string[] {

        return ['ID', 'Conversation_ID', 'Uploader_ID', 'Message_ID', 'Kind', 'MimeType', 'FileName', 'Size', 'Width', 'Height', 'DurationSeconds', 'ThumbnailMimeType', 'UploadedAt', 'createdAt', 'createdBy', 'modifiedAt', 'modifiedBy'];

    }


    protected entityName(): string {

        return 'MessageAttachments';

    }


    protected mapResult(Rows: unknown[]): AttachmentModel[] {

        return AttachmentModel.mapModel(Rows as MessageAttachments);

    }

}
