import { Message } from '@models/ChatService';
import { Either, left, right } from '@sweet-monads/either';
import { AbstractError, ValidationError } from '@/errors';
import { SEARCH_LIMITS } from '@/constants/search';
import { SearchTerms } from '@/infrastructure/SearchTerms';
import { MessageRepository } from '@/repositories/message';
import { AccessService } from '@/services/access';
import { MessageOffsetInput, SearchService } from './protocols';
import { BaseServiceImplementation } from '../base/implementation';

export class SearchServiceImplementation extends BaseServiceImplementation<Message> implements SearchService {

    constructor(
        private readonly Access: AccessService,
        private readonly Messages: MessageRepository
    ) {

        super();

    }


    public async messageOffset(UserId: string, Input: MessageOffsetInput): Promise<Either<AbstractError, number>> {

        return this.execute(async () => {

            const oFound = await this.Access.requireMemberMessage(UserId, Input.Message_ID);

            if (oFound.isLeft()) {
                return left(oFound.value);
            }

            const oMessage = oFound.value.Message;

            return right(await this.Messages.countNewerThan(oMessage.ConversationId, oMessage.CreatedAt as string, oMessage.Id));

        });

    }


    /** Termo de busca curto demais pesa a leitura inteira da conversa: recusa antes de consultar. */
    public checkMessageQuery(Query: unknown): Either<AbstractError, boolean> {

        if (SearchTerms.usesFreeSearch(Query)) {
            return left(new ValidationError('error.searchNotSupported'));
        }

        if (SearchTerms.hasShortTextTerm(Query, SEARCH_LIMITS.minTermLength)) {
            return left(new ValidationError('error.searchTooShort', { min: SEARCH_LIMITS.minTermLength }));
        }

        return right(true);

    }

}
