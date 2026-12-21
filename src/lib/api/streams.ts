import type { BertUnlockEvent, PlaceStreamMessage } from './types';

export type StreamStatus = 'open' | 'error';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

export function parseBertUnlockEvent(value: unknown): BertUnlockEvent | null {
	if (!isRecord(value)) return null;
	if (typeof value.username !== 'string' || typeof value.channel !== 'string') return null;
	if (typeof value.bert !== 'string') return null;
	if (typeof value.is_zaza !== 'boolean' || typeof value.is_zaza_l !== 'boolean') return null;

	const event: BertUnlockEvent = {
		username: value.username,
		channel: value.channel,
		bert: value.bert,
		is_zaza: value.is_zaza,
		is_zaza_l: value.is_zaza_l
	};
	if (typeof value.emote_id === 'string') event.emote_id = value.emote_id;
	if (Array.isArray(value.emote_ids)) {
		event.emote_ids = value.emote_ids.filter((id): id is string => typeof id === 'string');
	}
	return event;
}

export function parsePlaceStreamMessage(value: unknown): PlaceStreamMessage | null {
	if (!isRecord(value) || typeof value.type !== 'string') return null;

	if (value.type === 'hello') {
		if (
			typeof value.revision !== 'number' ||
			typeof value.server_time_ms !== 'number' ||
			typeof value.next_place_at_ms !== 'number'
		) {
			return null;
		}
		return {
			type: 'hello',
			revision: value.revision,
			server_time_ms: value.server_time_ms,
			next_place_at_ms: value.next_place_at_ms
		};
	}

	if (value.type === 'pixel' && isRecord(value.event)) {
		const event = value.event;
		if (
			typeof event.rev !== 'number' ||
			typeof event.user !== 'string' ||
			typeof event.x !== 'number' ||
			typeof event.y !== 'number' ||
			typeof event.color !== 'number' ||
			typeof event.ts !== 'string'
		) {
			return null;
		}
		return {
			type: 'pixel',
			event: {
				rev: event.rev,
				user: event.user,
				x: event.x,
				y: event.y,
				color: event.color,
				ts: event.ts
			}
		};
	}

	return null;
}

function openSse<T>(
	path: string,
	parse: (value: unknown) => T | null,
	onMessage: (message: T) => void,
	onStatus?: (status: StreamStatus) => void
): () => void {
	if (typeof EventSource === 'undefined') {
		onStatus?.('error');
		return () => {};
	}

	const source = new EventSource(path);
	source.onopen = () => onStatus?.('open');
	source.onerror = () => onStatus?.('error');
	source.onmessage = (event: MessageEvent<string>) => {
		let value: unknown;
		try {
			value = JSON.parse(event.data);
		} catch {
			return;
		}
		const message = parse(value);
		if (message !== null) onMessage(message);
	};

	return () => source.close();
}

export function subscribeLiveFeed(
	onMessage: (event: BertUnlockEvent) => void,
	onStatus?: (status: StreamStatus) => void
): () => void {
	if (__USE_MOCKS__) {
		let closed = false;
		let closeMock: (() => void) | undefined;
		void import('./mocks/streams').then(({ subscribeMockLiveFeed }) => {
			if (closed) return;
			closeMock = subscribeMockLiveFeed(onMessage, onStatus);
		});
		return () => {
			closed = true;
			closeMock?.();
		};
	}

	return openSse('/api/live', parseBertUnlockEvent, onMessage, onStatus);
}

export function subscribePlaceStream(
	onMessage: (message: PlaceStreamMessage) => void,
	onStatus?: (status: StreamStatus) => void
): () => void {
	if (__USE_MOCKS__) {
		let closed = false;
		let closeMock: (() => void) | undefined;
		void import('./mocks/streams').then(({ subscribeMockPlaceStream }) => {
			if (closed) return;
			closeMock = subscribeMockPlaceStream(onMessage, onStatus);
		});
		return () => {
			closed = true;
			closeMock?.();
		};
	}

	return openSse('/api/place/stream', parsePlaceStreamMessage, onMessage, onStatus);
}
