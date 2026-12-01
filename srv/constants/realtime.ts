import type { ChatActivity } from '@/realtime/events';

export const WS_PATH = '/ws';

export const WS_HEARTBEAT_MILLIS = 30000;

export const WS_MAX_PAYLOAD_BYTES = 4096;

export const WS_EXPIRED_CLOSE_CODE = 4001;

export const WS_EXPIRED_CLOSE_REASON = 'token expired';

export const TYPING_THROTTLE_MILLIS = 2000;

export const TYPING_MAX_TRACKED_CONVERSATIONS = 50;

export const CHAT_ACTIVITIES: ReadonlyArray<ChatActivity> = ['typing', 'recording', 'uploading'];
