import { Message } from '@models/ChatService';
import { MENTION_ALL_COOLDOWN_MS, MENTION_LIMITS } from '@/constants/mentions';
import { MODERATOR_ROLES } from '@/constants/members';
import { MentionParser } from '@/infrastructure/MentionParser';
import { MentionTargets, NO_MENTIONS } from '@/models/mention-targets';
import { ConversationRepository } from '@/repositories/conversation';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { MessageMentionRepository } from '@/repositories/message-mention';
import { MentionService } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type AllGrant = {
    At: number;
    MessageId: string;
};

export class MentionServiceImplementation extends BaseServiceImplementation<Message> implements MentionService {

    private readonly allGrants = new Map<string, AllGrant>();

    constructor(
        private readonly Repository: MessageMentionRepository,
        private readonly Conversations: ConversationRepository,
        private readonly Members: ConversationMemberRepository
    ) {

        super();

    }


    /** Quem o texto menciona. @todos só para dono/admin em grupo, canal ou Geral e com o intervalo livre; nomes só para membros atuais, exceto o remetente. */
    public async resolve(ConversationId: string, SenderId: string, Text: string, MessageId: string): Promise<MentionTargets> {

        const oTokens = MentionParser.parse(Text);

        if (!oTokens.All && !oTokens.Usernames.length) {
            return NO_MENTIONS;
        }

        const bAll = oTokens.All && await this.canMentionAll(ConversationId, SenderId, MessageId);
        const aUserIds = await this.namedUserIds(ConversationId, SenderId, oTokens.Usernames);

        return { UserIds: aUserIds, All: bAll };

    }


    public async createFor(MessageId: string, Targets: MentionTargets): Promise<void> {

        await this.Repository.createFor(MessageId, Targets.UserIds);

    }


    public async replaceFor(MessageId: string, Targets: MentionTargets): Promise<void> {

        await this.Repository.replaceFor(MessageId, Targets.UserIds);

    }


    public async removeFor(MessageId: string): Promise<void> {

        await this.Repository.deleteByMessageId(MessageId);

    }


    private async canMentionAll(ConversationId: string, SenderId: string, MessageId: string): Promise<boolean> {

        const oConversation = await this.Conversations.findById(ConversationId);
        const oRoles = await this.Members.findRoles(SenderId, [ConversationId]);
        const bModerator = oConversation?.IsModerated === true && MODERATOR_ROLES.includes(oRoles.get(ConversationId) ?? '');

        return bModerator && this.takeAllSlot(ConversationId, MessageId);

    }


    /** Um @todos por intervalo por conversa; a mesma mensagem (edição) mantém a sua vaga. */
    private takeAllSlot(ConversationId: string, MessageId: string): boolean {

        const oGrant = this.allGrants.get(ConversationId);
        const iNow = Date.now();

        if (oGrant?.MessageId === MessageId) {
            return true;
        }

        if (oGrant && iNow - oGrant.At < MENTION_ALL_COOLDOWN_MS) {
            return false;
        }

        this.allGrants.set(ConversationId, { At: iNow, MessageId });

        return true;

    }


    /** Na ordem em que aparecem no texto, sem repetir e sem o remetente; o excedente do limite é ignorado. */
    private async namedUserIds(ConversationId: string, SenderId: string, Usernames: string[]): Promise<string[]> {

        if (!Usernames.length) {
            return [];
        }

        const oMembers = await this.Members.findMemberIdsByUsernames(ConversationId, Usernames);

        return Usernames
            .map((sUsername) => oMembers.get(sUsername))
            .filter((sUserId): sUserId is string => !!sUserId && sUserId !== SenderId)
            .slice(0, MENTION_LIMITS.maxPerMessage);

    }

}
