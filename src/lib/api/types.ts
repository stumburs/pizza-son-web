// Every API request and response type lives here.
// Shapes were derived from live responses (see web/api-samples) and API.md.
// Fields that could not be confirmed from a live sample are marked optional.

export type Timestamp = string;
export type CountMap = Record<string, number>;

export interface NameCount {
	name: string;
	count: number;
}

// ---------------------------------------------------------------- site summary

export interface BotSummary {
	name: string;
	prefix: string;
	twitch_channels: number;
	discord_channels: number;
	fluxer_channels: number;
}

export interface SiteTotals {
	channels: number;
	live_channels: number;
	streamed_seconds: number;
	messages: number;
	commands: number;
	listener_activations: number;
	unique_users: number;
	berts: number;
}

export interface ChannelSummary {
	name: string;
	platform: string;
	live: boolean;
	title?: string;
	game?: string;
	viewers?: number;
	thumbnail?: string;
	started_at?: Timestamp;
	uptime_seconds?: number;
	messages: number;
	commands: number;
	listeners: number;
	users: number;
	berts: number;
	streamed_seconds: number;
}

export interface SiteSummary {
	generated_at: Timestamp;
	bot: BotSummary;
	totals: SiteTotals;
	channels: ChannelSummary[];
	top_commands: NameCount[];
	top_listeners: NameCount[];
	top_berts: NameCount[];
}

// ---------------------------------------------------------------- tickets

export interface TicketRequest {
	name: string;
	type: 'Idea' | 'Issue';
	description: string;
	website?: string;
}

export interface TicketResponse {
	ok: boolean;
	message: string;
}

// ---------------------------------------------------------------- bert stats

export interface BertUnlockEvent {
	username: string;
	channel: string;
	bert: string;
	emote_id?: string;
	emote_ids?: string[];
	is_zaza: boolean;
	is_zaza_l: boolean;
}

export interface FirstPerson {
	user: string;
	timestamp: Timestamp;
}

export interface GoldenzazabertEvent {
	username: string;
	channel?: string;
	timestamp: Timestamp;
}

export interface GlobalStats {
	total_activations: number;
	total_zazas: number;
	total_zaza_ls: number;
	total_double_zazas: number;
	channel_count: number;
	channel_totals: CountMap;
	users: CountMap;
	berts: CountMap;
	hourly_timeline: CountMap;
	first_person_per_bert: Record<string, Record<string, FirstPerson>>;
	goldenzazabert_hall: GoldenzazabertEvent[] | null;
}

export interface ChannelStats {
	channel: string;
	total_activations: number;
	total_zazas: number;
	total_zaza_ls: number;
	total_double_zazas: number;
	active_berts: string[];
	users: CountMap;
	berts: CountMap;
	daily_timeline: CountMap;
	hourly_timeline: CountMap;
	first_person_per_bert: Record<string, FirstPerson>;
	goldenzazabert_events: GoldenzazabertEvent[] | null;
}

export interface CollectedBert {
	count: number;
	zaza_count: number;
	zaza_l_count: number;
	double_zaza_count: number;
	first_seen: Timestamp;
	last_seen: Timestamp;
}

export interface UserChannelStats {
	total: number;
	total_zazas: number;
	total_zaza_ls: number;
	total_double_zazas: number;
	daily_timeline: CountMap;
	hourly_timeline: CountMap;
	collected: Record<string, CollectedBert>;
	missing: string[];
}

export interface UserStats {
	username: string;
	global_total: number;
	global_zazas: number;
	global_zaza_ls: number;
	global_double_zazas: number;
	channels: Record<string, UserChannelStats>;
}

export interface Emote {
	name: string;
	id: string;
}

// ---------------------------------------------------------------- quotes

export interface Quote {
	number: number;
	text: string;
	html: string;
	added_by: string;
	created_at: string;
}

export interface QuoteChannel {
	name: string;
	count: number;
	quotes: Quote[];
}

export interface QuotesResponse {
	generated_at: Timestamp;
	total: number;
	channels: QuoteChannel[];
}

// ---------------------------------------------------------------- docs

export interface CommandExample {
	input: string;
	output: string;
}

export interface CommandDoc {
	name: string;
	description: string;
	usage: string;
	permission: string;
	cooldown?: string;
	examples?: CommandExample[];
}

export interface CommandCategory {
	name: string;
	commands: CommandDoc[];
}

export interface ListenerDoc {
	name: string;
	description: string;
	permission: string;
	cooldown?: string;
	passive?: boolean;
}

export interface PermissionLevel {
	name: string;
	description: string;
}

export interface DocsResponse {
	generated_at: Timestamp;
	prefix: string;
	total_commands: number;
	total_listeners: number;
	commands: CommandCategory[];
	listeners: ListenerDoc[];
	permission_levels: PermissionLevel[];
}

// ---------------------------------------------------------------- vote

export interface VoteResults {
	total_ballots: number;
	totals: CountMap;
	appearances: CountMap;
	voters: string[];
}

export interface VoteSubmitRequest {
	voter: string;
	ranking: string[];
}

export interface VoteSubmitResponse {
	voter: string;
	ranking: string[];
	timestamp: Timestamp;
}

// ---------------------------------------------------------------- place

export interface PlaceUser {
	id: string;
	name: string;
	pixels: number;
	next_place_at_ms: number;
	color_counts: number[];
}

export interface PaletteColor {
	name: string;
	hex: string;
}

export interface PlaceCanvasInfo {
	width: number;
	height: number;
	revision: number;
}

export interface PlaceMeResponse {
	user: PlaceUser;
	palette: PaletteColor[];
	canvas: PlaceCanvasInfo;
	cooldown_ms: number;
	server_time_ms: number;
	next_place_at_ms: number;
}

export interface PlacePixelEvent {
	rev: number;
	user: string;
	x: number;
	y: number;
	color: number;
	ts: Timestamp;
}

export interface PlacePixelRequest {
	x: number;
	y: number;
	color: number;
}

export interface PlacePixelResponse {
	event: PlacePixelEvent;
	revision: number;
	next_place_at_ms: number;
	server_time_ms: number;
}

export interface PlaceCooldownError {
	error: string;
	message: string;
	next_place_at_ms?: number;
	server_time_ms?: number;
	retry_after_ms?: number;
}

export interface PlaceHelloMessage {
	type: 'hello';
	revision: number;
	server_time_ms: number;
	next_place_at_ms: number;
}

export interface PlacePixelMessage {
	type: 'pixel';
	event: PlacePixelEvent;
}

export type PlaceStreamMessage = PlaceHelloMessage | PlacePixelMessage;

export interface PlaceCanvasResponse {
	blob: Blob;
	revision: number;
	etag: string | null;
}

export interface PlaceColorCount extends PaletteColor {
	index: number;
	count: number;
}

export interface PlaceUserPixels {
	id: string;
	pixels: number;
}

export interface PlaceColorLeader extends PaletteColor {
	index: number;
	total: number;
	user: string;
	count: number;
}

export interface PlacePixelDetail {
	x: number;
	y: number;
	color: number;
	color_name: string;
	changes: number;
	since: Timestamp;
	age_seconds: number;
	user: string;
}

export interface PlaceStats {
	revision: number;
	generated_at: Timestamp;
	total_placements: number;
	unique_pixels: number;
	total_users: number;
	colors: PlaceColorCount[];
	top_users: PlaceUserPixels[];
	color_leaders: PlaceColorLeader[];
	first_pixel: PlacePixelEvent;
	last_pixel: PlacePixelEvent;
	most_changed_pixel: PlacePixelDetail;
	longest_surviving_pixel: PlacePixelDetail;
	recent_events: PlacePixelEvent[];
}

// ---------------------------------------------------------------- auth and panel
// Live panel endpoints require a session cookie and could not be probed.
// These types follow the documented contract in API.md.

export interface AuthLoginResponse {
	client_id: string;
}

export interface AuthCallbackRequest {
	token: string;
	redirect?: string;
}

export interface AuthCallbackResponse {
	token: string;
	username: string;
	display_name: string;
	channels: string[];
}

export interface AuthMeResponse {
	username: string;
	display_name: string;
	channels: string[];
	token?: string;
}

export interface PanelToggleItem {
	name: string;
	description: string;
	enabled: boolean;
	can_disable: boolean;
}

export type PanelChange =
	| { type: 'command'; name: string; enable: boolean }
	| { type: 'listener'; name: string; enable: boolean };

export interface PanelSaveRequest {
	channel: string;
	changes: PanelChange[];
}

export interface PanelSaveResponse {
	commands_updated: number;
	listeners_updated: number;
}

export interface PanelBertUserSummary {
	username: string;
	total: number;
	zazas: number;
	zaza_ls: number;
	double_zazas: number;
	last_seen?: Timestamp;
	log_entries: number;
}

export interface PanelBertOverview {
	channel: string;
	berts: string[];
	total_activations: number;
	user_count: number;
	log_entries: number;
	log_starts?: Timestamp;
	log_ends?: Timestamp;
	users: PanelBertUserSummary[];
}

export interface PanelQuote {
	number: number;
	text: string;
	added_by: string;
	created_at: string;
}

export interface PanelQuotesResponse {
	channel: string;
	count: number;
	quotes: PanelQuote[];
}

export interface PanelQuoteAddRequest {
	channel: string;
	text: string;
	added_by?: string;
	created_at?: string;
}

export interface PanelQuoteUpdateRequest {
	channel: string;
	number: number;
	text?: string;
	added_by?: string;
	created_at?: string;
}

export interface PanelQuoteDeleteRequest {
	channel: string;
	number: number;
}

export interface PanelQuoteDeleteResponse {
	removed: number;
	remaining: number;
}

export interface PanelQuoteReorderRequest {
	channel: string;
	order: number[];
}

export interface PanelBertRecord {
	bert: string;
	count: number;
	zazas: number;
	zaza_ls: number;
	double_zazas: number;
	first_seen: Timestamp;
	last_seen: Timestamp;
}

export interface PanelBertLogEntry {
	bert: string;
	timestamp: Timestamp;
	is_zaza: boolean;
	is_zaza_l: boolean;
	double_zaza: boolean;
}

export interface PanelBertUserResponse {
	username: string;
	total: number;
	zazas: number;
	zaza_ls: number;
	double_zazas: number;
	records: PanelBertRecord[];
	log: PanelBertLogEntry[];
	log_entries: number;
	channel_log_entries: number;
	log_starts?: Timestamp;
	log_ends?: Timestamp;
}

export interface PanelBertPurgeRequest {
	channel: string;
	user: string;
	from: Timestamp;
	until: Timestamp;
	partial: boolean;
	approximate: boolean;
	count: number;
}

export interface PanelBertPurgeResponse {
	removed: number;
	removed_by_bert: CountMap;
	partial: boolean;
	approximate: boolean;
	user_removed: boolean;
	warnings: string[];
	log_starts?: Timestamp;
}

export interface PanelDeleteUserRequest {
	channel: string;
	user: string;
}

export interface PanelDeleteUserResponse {
	removed: number;
}

export interface PanelErrorBody {
	error?: string;
	message?: string;
}
