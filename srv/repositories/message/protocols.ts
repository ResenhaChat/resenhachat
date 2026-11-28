import { MessageModel } from '@/models/message';
import { BaseRepository } from '../base';

export type ViewOnceInfo = {
    ID: string;
    Sender_ID: string | null;
};

export interface MessageRepository extends BaseRepository<MessageModel> {
    create(Message: MessageModel): Promise<void>;
    createMany(Batch: MessageModel[]): Promise<void>;
    findViewOnceInfo(Ids: string[]): Promise<ViewOnceInfo[]>;
}
