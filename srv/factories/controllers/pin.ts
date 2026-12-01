import { PinController } from '@/controllers/pin';
import { PinControllerImplementation } from '@/controllers/pin/implementation';
import { oPinServiceFactory } from '../services/pin';

const makePinController = (): PinController => {

    return new PinControllerImplementation(oPinServiceFactory);

};

export const oPinControllerFactory = makePinController();
