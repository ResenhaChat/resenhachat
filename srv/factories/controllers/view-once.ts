import { ViewOnceController } from '@/controllers/view-once';
import { ViewOnceControllerImplementation } from '@/controllers/view-once/implementation';
import { oViewOnceServiceFactory } from '../services/view-once';

const makeViewOnceController = (): ViewOnceController => {

    return new ViewOnceControllerImplementation(oViewOnceServiceFactory);

};

export const oViewOnceControllerFactory = makeViewOnceController();
