import { Request } from '@sap/cds';
import { Either } from '@sweet-monads/either';
import { MessageModel } from '@/models/message';
import { AbstractError } from '@/errors';
import { BaseService } from '../base';

export interface ViewOnceService extends BaseService<MessageModel> {
    /**
     * Registra a visualização antes de servir o binário. Falha fechada de propósito: se o registro não puder
     * ser gravado (ou o usuário já abriu), o conteúdo não sai. Só deve ser chamado para anexos de visualização única.
     */
    openStream(UserId: string, AttachmentId: string, MessageId: string, Property: string, Download: boolean, Request: Request): Promise<Either<AbstractError, boolean>>;
    /** Apaga o binário de visualizações únicas em que todos os destinatários já abriram (rede de segurança do job). */
    expireExhausted(): Promise<Either<AbstractError, number>>;
}
