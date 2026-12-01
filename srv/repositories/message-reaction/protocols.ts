import { MessageReactionModel } from '@/models/message-reaction';
import { BaseRepository } from '../base';

export interface MessageReactionRepository extends BaseRepository<MessageReactionModel> {
    findByUserAndMessages(UserId: string, MessageIds: string[]): Promise<MessageReactionModel[]>;
    upsert(Reaction: MessageReactionModel): Promise<boolean>;
    remove(MessageId: string, UserId: string): Promise<boolean>;
    deleteByMessageId(MessageId: string): Promise<void>;
}
