import { ConversationMemberModel } from '@/models/conversation-member';
import { MessageModel } from '@/models/message';

export type ReceiptStatus = 'Sent' | 'Delivered' | 'Read';

/**
 * LastDeliveredAt e LastReadAt são marcas d'água: "tudo até este instante foi entregue/lido".
 * Isso só vale porque as mensagens são gravadas e confirmadas em ordem de createdAt; um commit tardio
 * de uma mensagem mais antiga ficaria abaixo da marca e seria dado como entregue sem ter sido.
 */
export class ReceiptRules {

    /** Quem deve receber a mensagem: membros que já estavam na conversa quando ela foi enviada, exceto o remetente. */
    public static recipientsOf(Message: MessageModel, Members: ConversationMemberModel[]): ConversationMemberModel[] {

        const sSentAt = Message.CreatedAt ?? '';

        return Members.filter((oMember) => oMember.UserId !== Message.SenderId && oMember.JoinedAt <= sSentAt);

    }


    public static statusOf(Message: MessageModel, Members: ConversationMemberModel[]): ReceiptStatus {

        const aRecipients = this.recipientsOf(Message, Members);
        const sSentAt = Message.CreatedAt ?? '';

        if (!aRecipients.length) {
            return 'Sent';
        }

        if (aRecipients.every((oMember) => this.readAt(oMember, sSentAt) !== null)) {
            return 'Read';
        }

        if (aRecipients.every((oMember) => this.deliveredAt(oMember, sSentAt) !== null)) {
            return 'Delivered';
        }

        return 'Sent';

    }


    /** Instante em que o membro leu a mensagem enviada em SentAt, ou null se ainda não leu. */
    public static readAt(Member: ConversationMemberModel, SentAt: string): string | null {

        const sReadAt = Member.LastReadAt;

        return sReadAt && sReadAt >= SentAt ? sReadAt : null;

    }


    /** Instante em que o app do membro recebeu a mensagem (leitura também conta como recebimento). */
    public static deliveredAt(Member: ConversationMemberModel, SentAt: string): string | null {

        const sDeliveredAt = Member.LastDeliveredAt;

        if (sDeliveredAt && sDeliveredAt >= SentAt) {
            return sDeliveredAt;
        }

        return this.readAt(Member, SentAt);

    }

}
