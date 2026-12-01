import { MessageViewModel } from '@/models/message-view';
import { BaseRepository } from '../base';

export interface MessageViewRepository extends BaseRepository<MessageViewModel> {
    create(View: MessageViewModel): Promise<void>;
    exists(MessageId: string, UserId: string): Promise<boolean>;
    countByMessageId(MessageId: string): Promise<number>;
    deleteByMessageId(MessageId: string): Promise<void>;
    findByMessageIds(MessageIds: string[]): Promise<MessageViewModel[]>;
}
