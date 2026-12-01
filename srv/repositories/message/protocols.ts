import { MessageModel } from '@/models/message';
import { BaseRepository } from '../base';

export interface MessageRepository extends BaseRepository<MessageModel> {
    create(Message: MessageModel): Promise<void>;
    createMany(Batch: MessageModel[]): Promise<void>;
    findAccessStates(Ids: string[]): Promise<MessageModel[]>;
    updateText(Id: string, Text: string | null, EditedAt: string, MentionsAll: boolean): Promise<void>;
    markDeleted(Id: string, DeletedAt: string): Promise<void>;
    findSenderIdsSince(ConversationId: string, Since: string, ExcludeUserId: string): Promise<string[]>;
    countNewerThan(ConversationId: string, CreatedAt: string, MessageId: string): Promise<number>;
    setPin(Id: string, PinnedAt: string | null, PinnedById: string | null): Promise<void>;
    countPinned(ConversationId: string): Promise<number>;
    setLinkPreview(Id: string, PreviewId: string | null): Promise<void>;
    setLinkPreviewDisabled(Id: string, Disabled: boolean): Promise<void>;
}
