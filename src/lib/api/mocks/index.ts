import type { RequestOptions } from '../client';
import { ApiError } from '../error';
import type {
	AuthCallbackResponse,
	PanelChange,
	PanelSaveResponse,
	PlaceCanvasResponse,
	PlacePixelResponse,
	VoteSubmitResponse
} from '../types';
import {
	MOCK_AUTH_CHANNELS,
	MOCK_BERTS,
	MOCK_CHANNELS,
	MOCK_PALETTE,
	buildMockEmotes,
	buildMockUserStats,
	buildPanelBertOverview,
	buildPanelBertUser,
	buildPlaceMe,
	buildPlaceStats,
	deleteMockBertUser,
	deleteMockPanelQuote,
	getMockPanelQuotes,
	addMockPanelQuote,
	updateMockPanelQuote,
	reorderMockPanelQuotes,
	mockAuthMe,
	mockChannelStats,
	mockDocs,
	mockGlobal,
	mockPlaceState,
	mockQuotes,
	mockSummary,
	mockVoteState,
	panelCommandsFor,
	panelListenersFor,
	placeCanvasInfo,
	placeMockPixel,
	purgeMockBert,
	submitMockVote
} from './fixtures';
import { emitMockPixel } from './streams';

let mockSessionToken: string | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function requireAuth(options: RequestOptions): void {
	if (!mockSessionToken || options.authToken !== mockSessionToken) {
		throw new ApiError('Unauthorized', 401, 'Unauthorized');
	}
}

function requireAuthChannel(channel: string | null): string {
	if (!channel) throw new ApiError('missing channel', 400, { error: 'missing channel' });
	if (!(MOCK_AUTH_CHANNELS as readonly string[]).includes(channel)) {
		throw new ApiError('channel not allowed for this session', 400, {
			error: 'channel not allowed for this session'
		});
	}
	return channel;
}

function mockChatChannel(channel: string | null): string {
	if (!channel) throw new ApiError('missing name', 400, { error: 'missing name' });
	if (!(MOCK_CHANNELS as readonly string[]).includes(channel)) {
		throw new ApiError(`unknown channel: ${channel}`, 404, { error: 'unknown channel' });
	}
	return channel;
}

function mockCanvasBlob(): Promise<Blob> {
	return new Promise((resolve, reject) => {
		if (typeof document === 'undefined') {
			reject(new ApiError('Canvas is only available in the browser.', 0));
			return;
		}
		const canvas = document.createElement('canvas');
		canvas.width = placeCanvasInfo().width;
		canvas.height = placeCanvasInfo().height;
		const context = canvas.getContext('2d');
		if (!context) {
			reject(new ApiError('Could not create a 2D canvas context.', 0));
			return;
		}
		const background = MOCK_PALETTE[27]?.hex ?? '#000000';
		context.fillStyle = background;
		context.fillRect(0, 0, canvas.width, canvas.height);
		for (const [key, colorIndex] of mockPlaceState.pixels) {
			const [x = 0, y = 0] = key.split(',').map(Number);
			const color = MOCK_PALETTE[colorIndex];
			if (!color) continue;
			context.fillStyle = color.hex;
			context.fillRect(x, y, 1, 1);
		}
		canvas.toBlob((blob) => {
			if (blob) resolve(blob);
			else reject(new ApiError('Could not encode the canvas image.', 0));
		}, 'image/png');
	});
}

export async function mockPlaceCanvas(): Promise<PlaceCanvasResponse> {
	const blob = await mockCanvasBlob();
	return {
		blob,
		revision: mockPlaceState.revision,
		etag: `"mock-${mockPlaceState.revision}"`
	};
}

export async function handleMockRequest<T>(
	method: string,
	path: string,
	options: RequestOptions
): Promise<T> {
	// Yield once so loading states are visible in mock mode too.
	await Promise.resolve();

	const url = new URL(path, 'http://mock.local');
	const route = url.searchParams;
	const param = (name: string) => route.get(name);
	const body = options.body;

	switch (`${method} ${url.pathname}`) {
		case 'GET /api/site/summary':
			return { ...mockSummary, generated_at: new Date().toISOString() } as T;

		case 'GET /api/global':
			return mockGlobal as T;

		case 'GET /api/channel': {
			const channel = mockChatChannel(param('name'));
			const stats = mockChannelStats[channel];
			if (!stats) throw new ApiError('unknown channel', 404);
			return stats as T;
		}

		case 'GET /api/user': {
			const rawName = param('name');
			if (!rawName) throw new ApiError('missing name', 400, { error: 'missing name' });
			const name = rawName.toLowerCase();
			if (!mockGlobal.users[name]) {
				throw new ApiError('user not found', 404, { error: 'user not found' });
			}
			return buildMockUserStats(name) as T;
		}

		case 'GET /api/emotes': {
			const channel = mockChatChannel(param('channel'));
			return buildMockEmotes(channel) as T;
		}

		case 'GET /api/quotes':
			return { ...mockQuotes, generated_at: new Date().toISOString() } as T;

		case 'GET /api/docs':
			return mockDocs as T;

		case 'POST /api/tickets': {
			if (
				!isRecord(body) ||
				typeof body.name !== 'string' ||
				(body.type !== 'Idea' && body.type !== 'Issue') ||
				typeof body.description !== 'string'
			) {
				throw new ApiError('Invalid ticket request', 400, { error: 'invalid_request' });
			}
			return { ok: true, message: 'Ticket submitted successfully.' } as T;
		}

		case 'GET /api/vote/results':
			return mockVoteState as T;

		case 'POST /api/vote/submit': {
			if (!isRecord(body)) throw new ApiError('invalid body', 400);
			const voter = typeof body.voter === 'string' ? body.voter : '';
			const ranking = Array.isArray(body.ranking)
				? body.ranking.filter((name): name is string => typeof name === 'string')
				: [];
			submitMockVote(voter, ranking);
			const response: VoteSubmitResponse = {
				voter: voter.trim(),
				ranking: ranking.map((name) => name.trim()).filter(Boolean),
				timestamp: new Date().toISOString()
			};
			return response as T;
		}

		case 'GET /api/place/me':
			return buildPlaceMe() as T;

		case 'POST /api/place/pixel': {
			if (!isRecord(body)) throw new ApiError('invalid body', 400);
			const x = Number(body.x);
			const y = Number(body.y);
			const color = Number(body.color);
			const event = placeMockPixel(x, y, color);
			emitMockPixel(event);
			const now = Date.now();
			const response: PlacePixelResponse = {
				event,
				revision: event.rev,
				next_place_at_ms: mockPlaceState.user.next_place_at_ms,
				server_time_ms: now
			};
			return response as T;
		}

		case 'GET /api/place/stats':
			return buildPlaceStats() as T;

		case 'GET /api/auth/login':
			return { client_id: 'mock-client-id' } as T;

		case 'POST /api/auth/callback': {
			if (!isRecord(body) || typeof body.token !== 'string' || !body.token.trim()) {
				throw new ApiError('missing token', 400, { error: 'missing token' });
			}
			mockSessionToken = 'mock-session-token';
			const response: AuthCallbackResponse = {
				token: mockSessionToken,
				username: mockAuthMe.username,
				display_name: mockAuthMe.display_name,
				channels: [...mockAuthMe.channels]
			};
			return response as T;
		}

		case 'GET /api/auth/me':
			requireAuth(options);
			return { ...mockAuthMe, channels: [...mockAuthMe.channels] } as T;

		case 'POST /api/auth/logout':
			requireAuth(options);
			mockSessionToken = null;
			return undefined as T;

		case 'GET /api/panel/commands': {
			requireAuth(options);
			const channel = requireAuthChannel(param('channel'));
			return panelCommandsFor(channel).map((item) => ({ ...item })) as T;
		}

		case 'GET /api/panel/listeners': {
			requireAuth(options);
			const channel = requireAuthChannel(param('channel'));
			return panelListenersFor(channel).map((item) => ({ ...item })) as T;
		}

		case 'POST /api/panel/save': {
			requireAuth(options);
			if (!isRecord(body) || typeof body.channel !== 'string' || !Array.isArray(body.changes)) {
				throw new ApiError('invalid save request', 400, { error: 'invalid save request' });
			}
			const channel = requireAuthChannel(body.channel);
			const commands = panelCommandsFor(channel);
			const listeners = panelListenersFor(channel);
			let commandsUpdated = 0;
			let listenersUpdated = 0;
			for (const raw of body.changes) {
				if (!isRecord(raw)) continue;
				const change = raw as unknown as PanelChange;
				if (typeof change.name !== 'string' || typeof change.enable !== 'boolean') continue;
				const list = change.type === 'command' ? commands : listeners;
				const target = list.find((item) => item.name === change.name);
				if (!target) continue;
				if (!change.enable && !target.can_disable) continue;
				if (target.enabled === change.enable) continue;
				target.enabled = change.enable;
				if (change.type === 'command') commandsUpdated += 1;
				else listenersUpdated += 1;
			}
			const response: PanelSaveResponse = {
				commands_updated: commandsUpdated,
				listeners_updated: listenersUpdated
			};
			return response as T;
		}

		case 'GET /api/panel/quotes': {
			requireAuth(options);
			const channel = requireAuthChannel(param('channel'));
			return getMockPanelQuotes(channel) as T;
		}

		case 'POST /api/panel/quotes/add': {
			requireAuth(options);
			if (!isRecord(body) || typeof body.channel !== 'string' || typeof body.text !== 'string') {
				throw new ApiError('invalid quote request', 400, { error: 'invalid quote request' });
			}
			const channel = requireAuthChannel(body.channel);
			return addMockPanelQuote(
				channel,
				body.text,
				typeof body.added_by === 'string' ? body.added_by : '',
				typeof body.created_at === 'string' ? body.created_at : ''
			) as T;
		}

		case 'POST /api/panel/quotes/update': {
			requireAuth(options);
			if (
				!isRecord(body) ||
				typeof body.channel !== 'string' ||
				typeof body.number !== 'number'
			) {
				throw new ApiError('invalid quote request', 400, { error: 'invalid quote request' });
			}
			const channel = requireAuthChannel(body.channel);
			return updateMockPanelQuote(channel, body.number, {
				text: typeof body.text === 'string' ? body.text : undefined,
				added_by: typeof body.added_by === 'string' ? body.added_by : undefined,
				created_at: typeof body.created_at === 'string' ? body.created_at : undefined
			}) as T;
		}

		case 'POST /api/panel/quotes/delete': {
			requireAuth(options);
			if (
				!isRecord(body) ||
				typeof body.channel !== 'string' ||
				typeof body.number !== 'number'
			) {
				throw new ApiError('invalid quote request', 400, { error: 'invalid quote request' });
			}
			const channel = requireAuthChannel(body.channel);
			return deleteMockPanelQuote(channel, body.number) as T;
		}

		case 'POST /api/panel/quotes/reorder': {
			requireAuth(options);
			if (
				!isRecord(body) ||
				typeof body.channel !== 'string' ||
				!Array.isArray(body.order) ||
				!body.order.every((number) => typeof number === 'number')
			) {
				throw new ApiError('invalid quote request', 400, { error: 'invalid quote request' });
			}
			const channel = requireAuthChannel(body.channel);
			return reorderMockPanelQuotes(channel, body.order as number[]) as T;
		}

		case 'GET /api/panel/bert/overview': {
			requireAuth(options);
			const channel = requireAuthChannel(param('channel'));
			return buildPanelBertOverview(channel) as T;
		}

		case 'GET /api/panel/bert/user': {
			requireAuth(options);
			const channel = requireAuthChannel(param('channel'));
			const user = param('user');
			if (!user) throw new ApiError('missing user', 400, { error: 'missing user' });
			const limit = Number(param('limit') ?? '50') || 50;
			return buildPanelBertUser(channel, user, limit) as T;
		}

		case 'POST /api/panel/bert/purge': {
			requireAuth(options);
			if (!isRecord(body) || typeof body.channel !== 'string' || typeof body.user !== 'string') {
				throw new ApiError('invalid purge request', 400, { error: 'invalid purge request' });
			}
			const channel = requireAuthChannel(body.channel);
			const fromMs = typeof body.from === 'string' ? Date.parse(body.from) : Number.NaN;
			const untilMs = typeof body.until === 'string' ? Date.parse(body.until) : Number.NaN;
			if (!Number.isFinite(fromMs) || !Number.isFinite(untilMs) || fromMs >= untilMs) {
				throw new ApiError('from must be before until', 400, {
					error: 'from must be before until'
				});
			}
			const count = Number(body.count) || 0;
			if (count < 0) throw new ApiError('count must be zero or greater', 400);
			return purgeMockBert(
				channel,
				body.user,
				fromMs,
				untilMs,
				Boolean(body.partial),
				Boolean(body.approximate),
				count
			) as T;
		}

		case 'POST /api/panel/bert/delete-user': {
			requireAuth(options);
			if (!isRecord(body) || typeof body.channel !== 'string' || typeof body.user !== 'string') {
				throw new ApiError('invalid delete request', 400, { error: 'invalid delete request' });
			}
			const channel = requireAuthChannel(body.channel);
			return deleteMockBertUser(channel, body.user) as T;
		}

		default:
			throw new ApiError(`Mock route not found: ${method} ${url.pathname}`, 404, {
				error: 'not found'
			});
	}
}
