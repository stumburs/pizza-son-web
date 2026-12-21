import type { BertUnlockEvent, PlacePixelEvent, PlaceStreamMessage } from '../types';
import { MOCK_BERTS, MOCK_CHANNELS, mockLiveEmoteIds, mockPlaceState } from './fixtures';
import type { StreamStatus } from '../streams';

interface LiveSubscriber {
	onMessage: (event: BertUnlockEvent) => void;
	onStatus?: (status: StreamStatus) => void;
}

interface PlaceSubscriber {
	onMessage: (message: PlaceStreamMessage) => void;
	onStatus?: (status: StreamStatus) => void;
}

const liveSubscribers = new Set<LiveSubscriber>();
const placeSubscribers = new Set<PlaceSubscriber>();
const liveUsernames = ['alice', 'bob', 'carol', 'dave', 'mock_viewer'];
let liveTimer: ReturnType<typeof setInterval> | null = null;
let liveKickoff: ReturnType<typeof setTimeout> | null = null;
let liveCounter = 0;

function nextLiveEvent(): BertUnlockEvent {
	liveCounter += 1;
	const channel = MOCK_CHANNELS[liveCounter % 3] ?? MOCK_CHANNELS[0];
	const bert = MOCK_BERTS[(liveCounter * 5) % MOCK_BERTS.length] ?? MOCK_BERTS[0];
	const username = liveUsernames[liveCounter % liveUsernames.length] ?? 'alice';
	const emoteIds = mockLiveEmoteIds(bert);
	const event: BertUnlockEvent = {
		username,
		channel,
		bert,
		is_zaza: liveCounter % 4 === 0,
		is_zaza_l: liveCounter % 9 === 0
	};
	if (emoteIds.length > 1) event.emote_ids = emoteIds;
	else if (emoteIds[0]) event.emote_id = emoteIds[0];
	return event;
}

function emitLive(): void {
	const event = nextLiveEvent();
	for (const subscriber of liveSubscribers) {
		subscriber.onMessage(event);
	}
}

function stopLiveTimers(): void {
	if (liveTimer) clearInterval(liveTimer);
	if (liveKickoff) clearTimeout(liveKickoff);
	liveTimer = null;
	liveKickoff = null;
}

export function subscribeMockLiveFeed(
	onMessage: (event: BertUnlockEvent) => void,
	onStatus?: (status: StreamStatus) => void
): () => void {
	const subscriber: LiveSubscriber = { onMessage, onStatus };
	liveSubscribers.add(subscriber);
	onStatus?.('open');

	if (!liveTimer) {
		liveKickoff = setTimeout(() => {
			emitLive();
			liveTimer = setInterval(emitLive, 4500);
		}, 900);
	}

	return () => {
		liveSubscribers.delete(subscriber);
		if (liveSubscribers.size === 0) stopLiveTimers();
	};
}

function sendPlaceHello(subscriber: PlaceSubscriber): void {
	subscriber.onMessage({
		type: 'hello',
		revision: mockPlaceState.revision,
		server_time_ms: Date.now(),
		next_place_at_ms: mockPlaceState.user.next_place_at_ms
	});
}

export function subscribeMockPlaceStream(
	onMessage: (message: PlaceStreamMessage) => void,
	onStatus?: (status: StreamStatus) => void
): () => void {
	const subscriber: PlaceSubscriber = { onMessage, onStatus };
	placeSubscribers.add(subscriber);
	onStatus?.('open');
	// The live stream sends its hello event as soon as the connection opens.
	sendPlaceHello(subscriber);

	return () => {
		placeSubscribers.delete(subscriber);
	};
}

export function emitMockPixel(event: PlacePixelEvent): void {
	for (const subscriber of placeSubscribers) {
		subscriber.onMessage({ type: 'pixel', event });
	}
}
