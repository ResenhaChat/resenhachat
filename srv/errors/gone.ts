import { AbstractError, MessageArgs } from './abstract';

export class GoneError extends AbstractError {

    constructor(message: string, args?: MessageArgs) {
        super(message, 410, args);
    }

}
