import { ReceiptController } from '@/controllers/receipt';
import { ReceiptControllerImplementation } from '@/controllers/receipt/implementation';
import { oReceiptServiceFactory } from '../services/receipt';

const makeReceiptController = (): ReceiptController => {

    return new ReceiptControllerImplementation(oReceiptServiceFactory);

};

export const oReceiptControllerFactory = makeReceiptController();
