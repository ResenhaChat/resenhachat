/** Quem a mensagem menciona: usuários nomeados (membros, sem o remetente) e, se válido, todos da conversa. */
export type MentionTargets = {
    UserIds: readonly string[];
    All: boolean;
};

export const NO_MENTIONS: MentionTargets = { UserIds: [], All: false };
