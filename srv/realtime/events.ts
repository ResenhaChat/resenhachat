/**
 * Contrato de eventos WebSocket (/ws) com o front.
 *
 * Eventos S→C são avisos: o front relê os dados pelo OData. Eventos C→S são efêmeros e nunca vão para o banco.
 * `typing` carrega `Activity` ('typing' | 'recording' | 'uploading'); cliente antigo que não envia `Activity` é tratado como 'typing'.
 */
export type ChatActivity = 'typing' | 'recording' | 'uploading';

export type RealtimeEvent =
    | { type: 'presence.snapshot'; payload: { OnlineUserIds: string[] } }
    | { type: 'presence.changed'; payload: { UserId: string; IsOnline: boolean; LastSeenAt: string | null } }
    | { type: 'message.created'; payload: { ConversationId: string; MessageId: string; SenderId: string | null } }
    // Texto ou legenda editados; vai a todos os membros, inclusive ao autor, para atualizar as outras abas.
    | { type: 'message.updated'; payload: { ConversationId: string; MessageId: string } }
    // Apagada para todos os membros; o front relê a mensagem (texto e anexo já saíram) e a prévia da conversa.
    | { type: 'message.deleted'; payload: { ConversationId: string; MessageId: string } }
    | { type: 'conversation.read'; payload: { ConversationId: string; UserId: string; LastReadAt: string } }
    // Entrega avançou até LastDeliveredAt para UserIds (um evento por lote). Vai só a quem enviou as mensagens: atualiza os ticks.
    | { type: 'conversation.delivered'; payload: { ConversationId: string; UserIds: string[]; LastDeliveredAt: string } }
    // Reação criada, trocada ou removida; vai a todos os membros. O front relê a mensagem e a contagem de reações.
    | { type: 'message.reacted'; payload: { ConversationId: string; MessageId: string } }
    // Fixada ou desafixada; vai a todos os membros. O front relê a lista de fixadas da conversa.
    | { type: 'message.pinned'; payload: { ConversationId: string; MessageId: string; Pinned: boolean } }
    | { type: 'conversation.created'; payload: { ConversationId: string } }
    | { type: 'conversation.updated'; payload: { ConversationId: string } }
    | { type: 'user.updated'; payload: { UserId: string } }
    | { type: 'members.changed'; payload: { ConversationId: string } }
    | { type: 'conversation.left'; payload: { ConversationId: string; Reason: 'left' | 'removed' } }
    | { type: 'message.viewed'; payload: { ConversationId: string; MessageId: string; UserId: string } }
    | { type: 'typing'; payload: { ConversationId: string; UserId: string; Activity: ChatActivity } }
    | { type: 'ping'; payload: Record<string, never> }
    | { type: 'pong'; payload: Record<string, never> };

export type ClientEvent =
    | { type: 'typing'; payload: { ConversationId: string; Activity?: ChatActivity } }
    | { type: 'ping'; payload: Record<string, never> }
    | { type: 'pong'; payload: Record<string, never> };
