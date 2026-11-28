import { AttachmentModel } from '@/models/attachment';
import { BaseRepository } from '../base';

export type ViewOnceAttachment = {
    AttachmentId: string;
    MessageId: string;
};

export interface AttachmentRepository extends BaseRepository<AttachmentModel> {
    create(Attachment: AttachmentModel): Promise<void>;
    linkToMessage(Id: string, MessageId: string, ViewOnce: boolean): Promise<number>;
    countPendingByUploader(UserId: string): Promise<number>;
    findByMessageId(MessageId: string): Promise<AttachmentModel | null>;
    hasContent(Id: string): Promise<boolean>;
    clearContent(Id: string): Promise<void>;
    findViewOnceWithContent(): Promise<ViewOnceAttachment[]>;
    findExpiredMessageIds(MessageIds: string[]): Promise<string[]>;
    deleteOrphansCreatedBefore(CutoffIso: string): Promise<number>;
}
