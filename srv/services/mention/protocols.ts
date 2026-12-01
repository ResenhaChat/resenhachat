import { Message } from '@models/ChatService';
import { MentionTargets } from '@/models/mention-targets';
import { BaseService } from '../base';

export interface MentionService extends BaseService<Message> {
    resolve(ConversationId: string, SenderId: string, Text: string, MessageId: string): Promise<MentionTargets>;
    createFor(MessageId: string, Targets: MentionTargets): Promise<void>;
    replaceFor(MessageId: string, Targets: MentionTargets): Promise<void>;
    removeFor(MessageId: string): Promise<void>;
}
