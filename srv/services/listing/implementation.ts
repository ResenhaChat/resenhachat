import { Conversation, Member, Message, PublicChannel } from '@models/ChatService';
import { ConversationModel } from '@/models/conversation';
import { MessageModel } from '@/models/message';
import { SystemText } from '@/infrastructure/SystemText';
import { ConversationRepository } from '@/repositories/conversation';
import { ConversationMemberRepository } from '@/repositories/conversation-member';
import { MessageRepository } from '@/repositories/message';
import { MessageViewRepository } from '@/repositories/message-view';
import { AttachmentRepository } from '@/repositories/attachment';
import { MessageViewModel } from '@/models/message-view';
import { UserModel } from '@/models/user';
import { MessageReactionRepository } from '@/repositories/message-reaction';
import { MessageMentionRepository } from '@/repositories/message-mention';
import { UserRepository } from '@/repositories/user';
import { ReceiptService } from '@/services/receipt';
import { ListingService } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

type ConversationSummary = {
    Title: string;
    DirectPeer_ID: string | null;
    DirectPeerHasAvatar: boolean | null;
    DirectPeerAvatarVersion: number | null;
    MemberCount: number;
    MyRole: string | null;
};

const EMPTY_SUMMARY: ConversationSummary = {
    Title: '',
    DirectPeer_ID: null,
    DirectPeerHasAvatar: null,
    DirectPeerAvatarVersion: null,
    MemberCount: 0,
    MyRole: null
};

type LastMessageHolder = { LastMessage?: string | null };

type DeleteScope = { Role: string | null; Moderated: boolean };

type LastMessageTarget = { Id: string; Target: LastMessageHolder };

export class ListingServiceImplementation extends BaseServiceImplementation<Conversation> implements ListingService {

    constructor(
        private readonly Conversations: ConversationRepository,
        private readonly Members: ConversationMemberRepository,
        private readonly Users: UserRepository,
        private readonly MessageItems: MessageRepository,
        private readonly Views: MessageViewRepository,
        private readonly Attachments: AttachmentRepository,
        private readonly Reactions: MessageReactionRepository,
        private readonly Receipts: ReceiptService,
        private readonly Mentions: MessageMentionRepository
    ) {

        super();

    }


    public async applyConversations(UserId: string, Rows: Conversation | Conversation[] | undefined): Promise<void> {

        const aRows = this.toArray(Rows).filter((oRow) => !!oRow.ID);
        const aIds = aRows.map((oRow) => oRow.ID as string);
        const oSummaries = await this.summarize(UserId, aIds);
        const oUnread = await this.Conversations.countUnread(UserId, aIds);
        const oMentions = await this.Conversations.countUnreadMentions(UserId, aIds);

        aRows.forEach((oRow) => {

            const sId = oRow.ID as string;

            Object.assign(oRow, this.summaryOf(oSummaries, sId), { UnreadCount: oUnread.get(sId) ?? 0, UnreadMentionCount: oMentions.get(sId) ?? 0 });

        });

    }


    public async applyMembers(UserId: string, Rows: Member | Member[] | undefined): Promise<void> {

        const aRows = this.toArray(Rows).filter((oRow) => !!oRow.Conversation_ID);
        const aIds = aRows.map((oRow) => oRow.Conversation_ID as string);
        const oSummaries = await this.summarize(UserId, aIds);
        const oUnread = await this.Conversations.countUnread(UserId, aIds);
        const oMentions = await this.Conversations.countUnreadMentions(UserId, aIds);

        aRows.forEach((oRow) => {

            const sId = oRow.Conversation_ID as string;
            const oSummary = this.summaryOf(oSummaries, sId);

            Object.assign(oRow, {
                Title: oSummary.Title,
                DirectPeer_ID: oSummary.DirectPeer_ID,
                UnreadCount: oUnread.get(sId) ?? 0,
                UnreadMentionCount: oMentions.get(sId) ?? 0
            });

            if (oRow.Conversation) {
                Object.assign(oRow.Conversation, oSummary);
            }

        });

    }


    public async applyChannels(UserId: string, Rows: PublicChannel | PublicChannel[] | undefined): Promise<void> {

        const aRows = this.toArray(Rows).filter((oRow) => !!oRow.ID);
        const oSummaries = await this.summarize(UserId, aRows.map((oRow) => oRow.ID as string));

        aRows.forEach((oRow) => {

            const oSummary = this.summaryOf(oSummaries, oRow.ID as string);

            oRow.MemberCount = oSummary.MemberCount;
            oRow.IsMember = oSummary.MyRole !== null;

        });

    }


    public async translateMessages(Locale: string | undefined, Rows: Message | Message[] | undefined): Promise<void> {

        const aRows = this.toArray(Rows).filter((oRow) => !!oRow.ID && (!oRow.Kind || oRow.Kind === 'System'));

        if (!aRows.length) {
            return;
        }

        const aMessages = await this.MessageItems.findByIds(aRows.map((oRow) => oRow.ID as string));
        const oSystem = new Map<string, MessageModel>(aMessages
            .filter((oMessage) => !!oMessage.SystemKey)
            .map((oMessage): [string, MessageModel] => [oMessage.Id, oMessage]));

        aRows.forEach((oRow) => {

            const oMessage = oSystem.get(oRow.ID as string);

            if (oMessage?.SystemKey) {
                oRow.Text = SystemText.translate(oMessage.SystemKey, Locale, oMessage.SystemArgs);
            }

        });

    }


    public async applyMessageStates(UserId: string, Rows: Message | Message[] | undefined, WithTitle: boolean): Promise<void> {

        const aRows = this.toArray(Rows).filter((oRow) => !!oRow.ID);

        // Virtuais de view-once e de menção sempre presentes (null/false fora do caso): o UI5 acusa propriedade ausente.
        aRows.forEach((oRow) => Object.assign(oRow, { ViewedByMe: null, ViewCount: null, IsExpired: null, MentionsMe: false }));

        const aStates = await this.MessageItems.findAccessStates(aRows.map((oRow) => oRow.ID as string));
        const oStates = new Map<string, MessageModel>(aStates.map((oState): [string, MessageModel] => [oState.Id, oState]));
        const oScopes = await this.deleteScopesOf(UserId, aStates);
        const iNow = Date.now();

        aRows.forEach((oRow) => {

            const oState = oStates.get(oRow.ID as string);
            const oScope = oState ? oScopes.get(oState.ConversationId) : undefined;

            oRow.CanEdit = !!oState && oState.isSentBy(UserId) && oState.AllowsEdit && oState.isWithinEditWindow(iNow);
            oRow.CanDelete = !!oState && oState.canBeDeletedBy(UserId, oScope?.Role ?? null, oScope?.Moderated === true);
            oRow.CanPin = !!oState && !!oScope?.Role && oState.canBePinnedBy(oScope.Role, oScope.Moderated);

        });

        await this.applyViewOnceStates(UserId, aRows.filter((oRow) => oStates.get(oRow.ID as string)?.IsLiveViewOnce), oStates);
        await this.applyReactionAndReceiptStates(UserId, aRows, aStates);
        await this.applyMentionStates(UserId, aRows, oStates);
        if (WithTitle) {
            await this.applyConversationTitles(UserId, aRows, oStates);
        }

    }


    /** MentionsMe: menção nominal ou @todos de outro remetente; nunca em mensagem de sistema ou apagada. */
    private async applyMentionStates(UserId: string, Rows: Message[], States: Map<string, MessageModel>): Promise<void> {

        const oMentioned = await this.Mentions.findMentionedMessageIds(UserId, Rows.map((oRow) => oRow.ID as string));

        Rows.forEach((oRow) => {

            const sId = oRow.ID as string;
            const oState = States.get(sId);

            oRow.MentionsMe = !!oState && !oState.IsSystem && !oState.IsDeleted && !oState.isSentBy(UserId)
                && (oMentioned.has(sId) || oState.MentionsAll);

        });

    }


    /** ConversationTitle: nome do grupo/canal ou, em Direct, o nome do outro membro; um resumo em lote por página. */
    private async applyConversationTitles(UserId: string, Rows: Message[], States: Map<string, MessageModel>): Promise<void> {

        const aIds = [...new Set([...States.values()].map((oState) => oState.ConversationId))];
        const oSummaries = await this.summarize(UserId, aIds);

        Rows.forEach((oRow) => {

            const oState = States.get(oRow.ID as string);

            oRow.ConversationTitle = oState ? this.summaryOf(oSummaries, oState.ConversationId).Title : '';

        });

    }


    /** MyReaction e ReceiptStatus sempre presentes (null quando não se aplicam); uma consulta de reações e uma de membros por página. */
    private async applyReactionAndReceiptStates(UserId: string, Rows: Message[], States: MessageModel[]): Promise<void> {

        const oMine = new Map<string, string>((await this.Reactions.findByUserAndMessages(UserId, Rows.map((oRow) => oRow.ID as string)))
            .map((oReaction): [string, string] => [oReaction.MessageId, oReaction.Emoji]));
        const oStatuses = await this.Receipts.statusesOf(UserId, States);

        Rows.forEach((oRow) => {

            const sId = oRow.ID as string;

            Object.assign(oRow, { MyReaction: oMine.get(sId) ?? null, ReceiptStatus: oStatuses.get(sId) ?? null });

        });

    }


    private async applyViewOnceStates(UserId: string, Rows: Message[], States: Map<string, MessageModel>): Promise<void> {

        if (!Rows.length) {
            return;
        }

        const aIds = Rows.map((oRow) => oRow.ID as string);
        const oViewers = this.viewersOf(await this.Views.findByMessageIds(aIds));
        const aExpired = new Set(await this.Attachments.findExpiredMessageIds(aIds));

        Rows.forEach((oRow) => {

            const sId = oRow.ID as string;
            const aViewerIds = oViewers.get(sId) ?? [];
            const bSender = States.get(sId)?.SenderId === UserId;

            Object.assign(oRow, {
                ViewedByMe: bSender || aViewerIds.includes(UserId),
                ViewCount: bSender ? aViewerIds.length : null,
                IsExpired: aExpired.has(sId)
            });

        });

    }


    public async translateLastMessages(Locale: string | undefined, Rows: Conversation | Conversation[] | undefined): Promise<void> {

        const aTargets = this.toArray(Rows)
            .filter((oRow) => !!oRow.ID)
            .map((oRow) => ({ Id: oRow.ID as string, Target: oRow }));

        await this.applyLastMessages(Locale, aTargets);

    }


    public async translateMemberLastMessages(Locale: string | undefined, Rows: Member | Member[] | undefined): Promise<void> {

        const aTargets = this.toArray(Rows)
            .filter((oRow) => !!oRow.Conversation?.ID)
            .map((oRow) => ({ Id: oRow.Conversation?.ID as string, Target: oRow.Conversation as LastMessageHolder }));

        await this.applyLastMessages(Locale, aTargets);

    }


    private async applyLastMessages(Locale: string | undefined, Targets: LastMessageTarget[]): Promise<void> {

        if (!Targets.length) {
            return;
        }

        const aConversations = await this.Conversations.findByIds(Targets.map((oTarget) => oTarget.Id));
        const oSystem = new Map<string, ConversationModel>(aConversations
            .filter((oConversation) => !!oConversation.LastMessageKey)
            .map((oConversation): [string, ConversationModel] => [oConversation.Id, oConversation]));

        Targets.forEach(({ Id, Target }) => {

            const oConversation = oSystem.get(Id);

            if (oConversation?.LastMessageKey) {
                Target.LastMessage = SystemText.preview(SystemText.translate(oConversation.LastMessageKey, Locale, oConversation.LastMessageArgs));
            }

        });

    }


    private async deleteScopesOf(UserId: string, States: MessageModel[]): Promise<Map<string, DeleteScope>> {

        const aIds = [...new Set(States.map((oState) => oState.ConversationId))];
        const oRoles = await this.Members.findRoles(UserId, aIds);
        const aConversations = await this.Conversations.findByIds(aIds);
        const oModerated = new Map<string, boolean>(aConversations.map((oConversation): [string, boolean] => [oConversation.Id, oConversation.IsModerated]));

        return new Map<string, DeleteScope>(aIds.map((sId): [string, DeleteScope] => [sId, { Role: oRoles.get(sId) ?? null, Moderated: oModerated.get(sId) === true }]));

    }


    private viewersOf(Views: MessageViewModel[]): Map<string, string[]> {

        const oViewers = new Map<string, string[]>();

        Views.forEach((oView) => oViewers.set(oView.MessageId, [...(oViewers.get(oView.MessageId) ?? []), oView.UserId]));

        return oViewers;

    }


    private toArray<Row>(Rows: Row | Row[] | undefined): Row[] {

        if (!Rows) {
            return [];
        }

        return Array.isArray(Rows) ? Rows : [Rows];

    }


    private summaryOf(oSummaries: Map<string, ConversationSummary>, ConversationId: string): ConversationSummary {

        return oSummaries.get(ConversationId) ?? EMPTY_SUMMARY;

    }


    private async summarize(UserId: string, ConversationIds: string[]): Promise<Map<string, ConversationSummary>> {

        const aIds = [...new Set(ConversationIds)];
        const oSummaries = new Map<string, ConversationSummary>();

        if (!aIds.length) {
            return oSummaries;
        }

        const aConversations = await this.Conversations.findByIds(aIds);
        const aDirectIds = aConversations.filter((oConversation) => oConversation.IsDirect).map((oConversation) => oConversation.Id);
        const oCounts = await this.Members.countByConversationIds(aIds);
        const oRoles = await this.Members.findRoles(UserId, aIds);
        const oPeers = await this.Members.findDirectPeers(UserId, aDirectIds);
        const oProfiles = await this.profilesOf([...oPeers.values()]);

        aConversations.forEach((oConversation) => {

            const sPeerId = oPeers.get(oConversation.Id);
            const oPeer = sPeerId ? oProfiles.get(sPeerId) : undefined;

            oSummaries.set(oConversation.Id, {
                Title: this.titleOf(oConversation, oPeer),
                DirectPeer_ID: sPeerId ?? null,
                DirectPeerHasAvatar: oPeer ? oPeer.HasAvatar : null,
                DirectPeerAvatarVersion: oPeer ? oPeer.AvatarVersion : null,
                MemberCount: oCounts.get(oConversation.Id) ?? 0,
                MyRole: oRoles.get(oConversation.Id) ?? null
            });

        });

        return oSummaries;

    }


    private async profilesOf(UserIds: string[]): Promise<Map<string, UserModel>> {

        if (!UserIds.length) {
            return new Map<string, UserModel>();
        }

        const aUsers = await this.Users.findByIds(UserIds);

        return new Map<string, UserModel>(aUsers.map((oUser): [string, UserModel] => [oUser.Id, oUser]));

    }


    private titleOf(Conversation: ConversationModel, Peer: UserModel | undefined): string {

        if (Conversation.IsDirect) {
            return Peer?.DisplayName ?? '';
        }

        return Conversation.Name ?? '';

    }

}
