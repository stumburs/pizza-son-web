import { getJson, postJson, requestPlaceCanvas } from './client';
import type {
	AuthCallbackResponse,
	AuthLoginResponse,
	AuthMeResponse,
	ChannelStats,
	DocsResponse,
	Emote,
	GlobalStats,
	PanelBertOverview,
	PanelBertPurgeRequest,
	PanelBertPurgeResponse,
	PanelBertUserResponse,
	PanelChange,
	PanelDeleteUserRequest,
	PanelDeleteUserResponse,
	PanelQuote,
	PanelQuoteAddRequest,
	PanelQuoteDeleteRequest,
	PanelQuoteDeleteResponse,
	PanelQuoteReorderRequest,
	PanelQuotesResponse,
	PanelQuoteUpdateRequest,
	PanelSaveRequest,
	PanelSaveResponse,
	PanelToggleItem,
	PlaceCanvasResponse,
	PlaceMeResponse,
	PlacePixelRequest,
	PlacePixelResponse,
	PlaceStats,
	QuotesResponse,
	SiteSummary,
	TicketRequest,
	TicketResponse,
	UserStats,
	VoteResults,
	VoteSubmitRequest,
	VoteSubmitResponse
} from './types';

// ---------------------------------------------------------------- public data

export function fetchSiteSummary() {
	return getJson<SiteSummary>('/api/site/summary');
}

export function submitTicket(payload: TicketRequest) {
	return postJson<TicketResponse>('/api/tickets', payload);
}

export function fetchGlobalStats() {
	return getJson<GlobalStats>('/api/global');
}

export function fetchChannelStats(channel: string) {
	return getJson<ChannelStats>(`/api/channel?name=${encodeURIComponent(channel)}`);
}

export function fetchUserStats(username: string) {
	return getJson<UserStats>(`/api/user?name=${encodeURIComponent(username)}`);
}

export function fetchEmotes(channel: string) {
	return getJson<Emote[]>(`/api/emotes?channel=${encodeURIComponent(channel)}`);
}

export function fetchQuotes() {
	return getJson<QuotesResponse>('/api/quotes');
}

export function fetchDocs() {
	return getJson<DocsResponse>('/api/docs');
}

export function fetchVoteResults() {
	return getJson<VoteResults>('/api/vote/results');
}

export function submitVote(payload: VoteSubmitRequest) {
	return postJson<VoteSubmitResponse>('/api/vote/submit', payload);
}

// ---------------------------------------------------------------- place

export function fetchPlaceMe() {
	return getJson<PlaceMeResponse>('/api/place/me');
}

export function placePixel(payload: PlacePixelRequest) {
	return postJson<PlacePixelResponse>('/api/place/pixel', payload);
}

export function fetchPlaceCanvas(): Promise<PlaceCanvasResponse> {
	return requestPlaceCanvas();
}

export function fetchPlaceStats() {
	return getJson<PlaceStats>('/api/place/stats');
}

// ---------------------------------------------------------------- auth and panel

export function fetchAuthLogin() {
	return getJson<AuthLoginResponse>('/api/auth/login');
}

export function exchangeAuthToken(token: string) {
	return postJson<AuthCallbackResponse>('/api/auth/callback', { token });
}

export async function beginPanelLogin(): Promise<AuthCallbackResponse | null> {
	const { client_id } = await fetchAuthLogin();
	if (__USE_MOCKS__) {
		return exchangeAuthToken('mock-twitch-token');
	}

	const redirect = encodeURIComponent(`${window.location.origin}/panel`);
	const url =
		'https://id.twitch.tv/oauth2/authorize' +
		'?client_id=' +
		encodeURIComponent(client_id) +
		'&redirect_uri=' +
		redirect +
		'&response_type=token' +
		'&scope=user:read:email';

	// Twitch refuses to render its consent screen inside an iframe.
	try {
		(window.top ?? window).location.href = url;
	} catch {
		window.location.href = url;
	}
	return null;
}

export function fetchAuthMe(authToken?: string) {
	return getJson<AuthMeResponse>('/api/auth/me', { authToken });
}

export function logoutPanel(authToken?: string) {
	return postJson<void>('/api/auth/logout', {}, { authToken });
}

export function fetchPanelCommands(channel: string, authToken?: string) {
	return getJson<PanelToggleItem[]>(
		`/api/panel/commands?channel=${encodeURIComponent(channel)}`,
		{ authToken }
	);
}

export function fetchPanelListeners(channel: string, authToken?: string) {
	return getJson<PanelToggleItem[]>(
		`/api/panel/listeners?channel=${encodeURIComponent(channel)}`,
		{ authToken }
	);
}

export function savePanelChanges(payload: PanelSaveRequest, authToken?: string) {
	return postJson<PanelSaveResponse>('/api/panel/save', payload, { authToken });
}

export function fetchPanelQuotes(channel: string, authToken?: string) {
	return getJson<PanelQuotesResponse>(
		`/api/panel/quotes?channel=${encodeURIComponent(channel)}`,
		{ authToken }
	);
}

export function addPanelQuote(payload: PanelQuoteAddRequest, authToken?: string) {
	return postJson<PanelQuote>('/api/panel/quotes/add', payload, { authToken });
}

export function updatePanelQuote(payload: PanelQuoteUpdateRequest, authToken?: string) {
	return postJson<PanelQuote>('/api/panel/quotes/update', payload, { authToken });
}

export function deletePanelQuote(payload: PanelQuoteDeleteRequest, authToken?: string) {
	return postJson<PanelQuoteDeleteResponse>('/api/panel/quotes/delete', payload, { authToken });
}

export function reorderPanelQuotes(payload: PanelQuoteReorderRequest, authToken?: string) {
	return postJson<PanelQuotesResponse>('/api/panel/quotes/reorder', payload, { authToken });
}

export function fetchPanelBertOverview(channel: string, authToken?: string) {
	return getJson<PanelBertOverview>(
		`/api/panel/bert/overview?channel=${encodeURIComponent(channel)}`,
		{ authToken }
	);
}

export function fetchPanelBertUser(channel: string, user: string, authToken?: string, limit = 50) {
	const params = new URLSearchParams({
		channel,
		user,
		limit: String(limit)
	});
	return getJson<PanelBertUserResponse>(`/api/panel/bert/user?${params.toString()}`, { authToken });
}

export function purgePanelBert(payload: PanelBertPurgeRequest, authToken?: string) {
	return postJson<PanelBertPurgeResponse>('/api/panel/bert/purge', payload, { authToken });
}

export function deletePanelBertUser(payload: PanelDeleteUserRequest, authToken?: string) {
	return postJson<PanelDeleteUserResponse>('/api/panel/bert/delete-user', payload, { authToken });
}

export type { PanelChange };
