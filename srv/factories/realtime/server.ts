import { RealtimeServer } from '@/realtime/server';
import { RealtimeServerImplementation } from '@/realtime/server/implementation';
import { oPresenceServiceFactory } from '../services/presence';
import { oReceiptServiceFactory } from '../services/receipt';
import { oRealtimeHubFactory } from './hub';

const makeRealtimeServer = (): RealtimeServer => {

    return new RealtimeServerImplementation(oRealtimeHubFactory, oPresenceServiceFactory, oReceiptServiceFactory);

};

export const oRealtimeServerFactory = makeRealtimeServer();
