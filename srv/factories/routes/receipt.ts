import { ReceiptRoute } from '@/routes/receipt/index';
import { ReceiptRouteImplementation } from '@/routes/receipt/implementation';
import { oReceiptControllerFactory } from '../controllers/receipt';

const makeReceiptRoute = (): ReceiptRoute => {

    return new ReceiptRouteImplementation(oReceiptControllerFactory);

};

export const oReceiptRouteFactory = makeReceiptRoute();
