import { MentionTargets } from '@/models/mention-targets';

export interface MessageMentionRepository {
    createFor(MessageId: string, UserIds: MentionTargets['UserIds']): Promise<void>;
    replaceFor(MessageId: string, UserIds: MentionTargets['UserIds']): Promise<void>;
    deleteByMessageId(MessageId: string): Promise<void>;
    findMentionedMessageIds(UserId: string, MessageIds: string[]): Promise<Set<string>>;
}
