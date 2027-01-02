// Development-only fixtures. Every object is typed with the real API types, so
// drift between fixtures and the live API surfaces as a type error.

import type {
	AuthMeResponse,
	ChannelStats,
	ChannelSummary,
	CollectedBert,
	CommandCategory,
	CountMap,
	DocsResponse,
	Emote,
	FirstPerson,
	GlobalStats,
	GoldenzazabertEvent,
	NameCount,
	PaletteColor,
	PanelBertLogEntry,
	PanelBertOverview,
	PanelBertRecord,
	PanelBertUserResponse,
	PanelBertUserSummary,
	PanelQuote,
	PanelQuotesResponse,
	PanelToggleItem,
	PermissionLevel,
	PlaceCanvasInfo,
	PlaceCooldownError,
	PlaceMeResponse,
	PlacePixelEvent,
	PlaceStats,
	PlaceUser,
	Quote,
	QuoteChannel,
	QuotesResponse,
	SiteSummary,
	UserChannelStats,
	UserStats,
	VoteResults
} from '../types';
import { ApiError } from '../error';

export const MOCK_CHANNELS = [
	'sir_lysergium',
	'super_xxl',
	'frytek2k',
	'pizza_tm',
	'skogsros'
] as const;

export const MOCK_BERTS = [
	'bert',
	'beet',
	'bort',
	'berd',
	'lubert',
	'beert',
	'alert',
	'bertbert',
	'BigBert',
	'PolarBert',
	'CineBert',
	'barbertque'
] as const;

const MOCK_USERS = [
	'alice',
	'bob',
	'carol',
	'dave',
	'erin',
	'frank',
	'grace',
	'heidi',
	'ivan',
	'judy',
	'mock_viewer'
] as const;

const MOCK_EMOTE_IDS: Record<string, string> = {
	bert: '01K6B3Y3SG5ZBAWXXVKX7BKBE5',
	beet: '01M474TRMPABV3N9AWCYFF0K00',
	beert: '01KMK9QK84KZ4TM598MABMM9PX',
	bertbert: '01J2EN4K8R0007SPGBMGWN0H44',
	bort: '01H5RB2J5G000C5XW1930AZH89',
	berd: '01M4SWP6FHDSPWV0T2XV37XEK0',
	alert: '01M5KYYFYTEF809K0037BEFMXP',
	bigbert1: '01M2SNBDCMF5ZZKVXAYCQ7PKJ6',
	bigbert2: '01M2SNBW7HGMMH1BWPPSDFPYRV',
	peepocheer: '01GFKMBAHG0007SC7A230SCCYX',
	zazabert: '01GTC38DH000009S59ZP7E49WA'
};

export function mockLiveEmoteIds(bert: string): string[] {
	const key = bert.toLowerCase();
	if (key === 'bigbert') {
		return [MOCK_EMOTE_IDS.bigbert1, MOCK_EMOTE_IDS.bigbert2].filter((id): id is string => Boolean(id));
	}
	const id = MOCK_EMOTE_IDS[key] ?? MOCK_EMOTE_IDS.bert;
	return id ? [id] : [];
}

export const MOCK_PALETTE: PaletteColor[] = [
	{ name: 'Dark red', hex: '#6D001A' },
	{ name: 'Red', hex: '#BE0039' },
	{ name: 'Orange red', hex: '#FF4500' },
	{ name: 'Orange', hex: '#FFA800' },
	{ name: 'Yellow', hex: '#FFD635' },
	{ name: 'Light yellow', hex: '#FFF8B8' },
	{ name: 'Dark green', hex: '#00A368' },
	{ name: 'Green', hex: '#00CC78' },
	{ name: 'Light green', hex: '#7EED56' },
	{ name: 'Dark teal', hex: '#00756F' },
	{ name: 'Teal', hex: '#009EAA' },
	{ name: 'Cyan', hex: '#00CCC0' },
	{ name: 'Dark blue', hex: '#2450A4' },
	{ name: 'Blue', hex: '#3690EA' },
	{ name: 'Light cyan', hex: '#51E9F4' },
	{ name: 'Indigo', hex: '#493AC1' },
	{ name: 'Purple blue', hex: '#6A5CFF' },
	{ name: 'Light blue', hex: '#94B3FF' },
	{ name: 'Dark purple', hex: '#811E9F' },
	{ name: 'Purple', hex: '#B44AC0' },
	{ name: 'Light purple', hex: '#E4ABFF' },
	{ name: 'Magenta', hex: '#DE107F' },
	{ name: 'Pink', hex: '#FF3881' },
	{ name: 'Light pink', hex: '#FF99AA' },
	{ name: 'Dark brown', hex: '#6D482F' },
	{ name: 'Brown', hex: '#9C6926' },
	{ name: 'Tan', hex: '#FFB470' },
	{ name: 'Black', hex: '#000000' },
	{ name: 'Dark grey', hex: '#515252' },
	{ name: 'Grey', hex: '#898D90' },
	{ name: 'Light grey', hex: '#D4D7D9' },
	{ name: 'White', hex: '#FFFFFF' }
];

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const bootTime = Date.now();

function pad(value: number): string {
	return String(value).padStart(2, '0');
}

function iso(ms: number): string {
	return new Date(ms).toISOString();
}

function hourKey(ms: number): string {
	const date = new Date(ms);
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:00`;
}

function dayKey(ms: number): string {
	const date = new Date(ms);
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Small deterministic wave so charts and rankings are stable between reloads.
function wave(index: number, seed: number, amplitude: number): number {
	const mixed = Math.abs(Math.sin((index + 1) * (seed + 3) * 0.7));
	return Math.round(mixed * amplitude);
}

function hourlySeries(hours: number, seed: number): CountMap {
	const map: CountMap = {};
	const currentHour = Math.floor(bootTime / HOUR) * HOUR;
	for (let i = hours - 1; i >= 0; i -= 1) {
		map[hourKey(currentHour - i * HOUR)] = wave(hours - i, seed, 14);
	}
	return map;
}

function dailySeries(days: number, seed: number): CountMap {
	const map: CountMap = {};
	const today = new Date(bootTime);
	today.setHours(0, 0, 0, 0);
	for (let i = days - 1; i >= 0; i -= 1) {
		map[dayKey(today.getTime() - i * DAY)] = wave(days - i, seed, 60) + 12;
	}
	return map;
}

function emote(name: string): Emote | null {
	const id = MOCK_EMOTE_IDS[name.toLowerCase()];
	return id ? { name, id } : null;
}

// ---------------------------------------------------------------- site summary

const MOCK_THUMBNAIL =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="#101013"/><rect x="6" y="6" width="8" height="8" fill="#e3a857"/><rect x="18" y="6" width="8" height="8" fill="#3a3a44"/><rect x="6" y="18" width="8" height="8" fill="#3a3a44"/><rect x="18" y="18" width="8" height="8" fill="#e3a857"/></svg>'
	);

function buildSummary(): SiteSummary {
	const liveStarted = bootTime - 2 * HOUR - 17 * MINUTE;
	const channels: ChannelSummary[] = [
		{
			name: 'sir_lysergium',
			platform: 'twitch',
			live: true,
			title: 'Weekend co-op and chat commands',
			game: 'Just Chatting',
			viewers: 184,
			thumbnail: MOCK_THUMBNAIL,
			started_at: iso(liveStarted),
			uptime_seconds: Math.round((bootTime - liveStarted) / 1000),
			messages: 37629,
			commands: 658,
			listeners: 10334,
			users: 368,
			berts: 28452,
			streamed_seconds: 935787
		},
		{
			name: 'pizza_tm',
			platform: 'twitch',
			live: false,
			messages: 22140,
			commands: 121,
			listeners: 312,
			users: 205,
			berts: 870,
			streamed_seconds: 421900
		},
		{
			name: 'super_xxl',
			platform: 'twitch',
			live: false,
			messages: 49555,
			commands: 6,
			listeners: 0,
			users: 184,
			berts: 2,
			streamed_seconds: 1158986
		},
		{
			name: 'skogsros',
			platform: 'twitch',
			live: false,
			messages: 12870,
			commands: 44,
			listeners: 180,
			users: 96,
			berts: 459,
			streamed_seconds: 301240
		},
		{
			name: 'frytek2k',
			platform: 'twitch',
			live: false,
			messages: 9012,
			commands: 18,
			listeners: 95,
			users: 61,
			berts: 310,
			streamed_seconds: 174300
		}
	];

	const topCommands: NameCount[] = [
		{ name: 'quote', count: 285 },
		{ name: 'rnn', count: 145 },
		{ name: 'counter', count: 96 },
		{ name: 'duel', count: 71 },
		{ name: 'bertle', count: 54 },
		{ name: 'predict', count: 33 }
	];
	const topListeners: NameCount[] = [
		{ name: 'bertcheck', count: 9718 },
		{ name: 'url', count: 431 },
		{ name: 'currency', count: 288 },
		{ name: 'counter', count: 154 },
		{ name: 'firsttimeberter', count: 82 },
		{ name: 'bertcheckcheck', count: 71 }
	];
	const topBerts: NameCount[] = [
		{ name: 'bert', count: 436 },
		{ name: 'bertsittingverycomfortablearoundacampfirewithitsfriends', count: 427 },
		{ name: 'hackerbert', count: 427 },
		{ name: 'bertday', count: 425 },
		{ name: 'BertRoss', count: 424 },
		{ name: 'alBertEinstein', count: 420 }
	];

	return {
		generated_at: iso(bootTime),
		bot: {
			name: 'pizza_son',
			prefix: '!',
			twitch_channels: 11,
			discord_channels: 6,
			fluxer_channels: 1
		},
		totals: {
			channels: 11,
			live_channels: 1,
			streamed_seconds: 3006139,
			messages: 112381,
			commands: 1039,
			listener_activations: 10833,
			unique_users: 697,
			berts: 29783
		},
		channels,
		top_commands: topCommands,
		top_listeners: topListeners,
		top_berts: topBerts
	};
}

// ---------------------------------------------------------------- bert stats

function buildChannelStats(channel: string, index: number): ChannelStats {
	const users: CountMap = {};
	const berts: CountMap = {};
	const activeBerts = MOCK_BERTS.map((name, offset) => {
		// Every second channel has a smaller active set to exercise the emote fallback.
		return offset < 8 || index % 2 === 0 ? name : null;
	}).filter((name): name is (typeof MOCK_BERTS)[number] => name !== null);

	const bertStart = 520 - index * 35;
	activeBerts.forEach((name, offset) => {
		const count = Math.max(6, bertStart - offset * 34 + wave(offset, index + 2, 18));
		berts[name] = count;
	});
	MOCK_USERS.forEach((user, offset) => {
		users[user] = Math.max(2, 260 - index * 22 - offset * 17 + wave(offset, index + 5, 30));
	});

	const totalActivations = Object.values(berts).reduce((sum, count) => sum + count, 0);
	const totalZazas = Math.round(totalActivations * 0.24);
	const totalZazaLs = Math.round(totalActivations * 0.07);
	const totalDoubleZazas = Math.max(1, Math.round(totalActivations * 0.015));

	const firstPerson: Record<string, FirstPerson> = {};
	activeBerts.forEach((bert, offset) => {
		const user = MOCK_USERS[(offset + index) % MOCK_USERS.length] ?? 'alice';
		firstPerson[bert] = {
			user,
			timestamp: iso(bootTime - (offset + 12 + index * 3) * DAY)
		};
	});

	const hall: GoldenzazabertEvent[] = [
		{
			username: MOCK_USERS[(index + 1) % MOCK_USERS.length] ?? 'bob',
			channel,
			timestamp: iso(bootTime - (index + 2) * DAY - 4 * HOUR)
		},
		{
			username: MOCK_USERS[(index + 4) % MOCK_USERS.length] ?? 'erin',
			channel,
			timestamp: iso(bootTime - (index + 6) * DAY - 90 * MINUTE)
		}
	];

	return {
		channel,
		total_activations: totalActivations,
		total_zazas: totalZazas,
		total_zaza_ls: totalZazaLs,
		total_double_zazas: totalDoubleZazas,
		active_berts: activeBerts,
		users,
		berts,
		daily_timeline: dailySeries(14, index + 1),
		hourly_timeline: hourlySeries(48, index + 11),
		first_person_per_bert: firstPerson,
		goldenzazabert_events: hall
	};
}

function buildGlobalStats(): GlobalStats {
	const channelStats = MOCK_CHANNELS.map((channel, index) => buildChannelStats(channel, index));
	const channelTotals: CountMap = {};
	const users: CountMap = {};
	const berts: CountMap = {};
	const firstPersonPerBert: Record<string, Record<string, FirstPerson>> = {};
	const hourly: CountMap = {};
	const hall: GoldenzazabertEvent[] = [];

	channelStats.forEach((stats, index) => {
		channelTotals[stats.channel] = stats.total_activations;
		for (const [user, count] of Object.entries(stats.users)) {
			users[user] = (users[user] ?? 0) + count;
		}
		for (const [bert, count] of Object.entries(stats.berts)) {
			berts[bert] = (berts[bert] ?? 0) + count;
		}
		firstPersonPerBert[stats.channel] = stats.first_person_per_bert;
		for (const [hour, count] of Object.entries(stats.hourly_timeline)) {
			hourly[hour] = (hourly[hour] ?? 0) + count;
		}
		for (const event of stats.goldenzazabert_events ?? []) {
			hall.push({ ...event, channel: stats.channel });
		}
		if (index === 0) {
			// Keep one channel without hall events to exercise the empty state.
			stats.goldenzazabert_events = [];
		}
	});

	const totalActivations = Object.values(channelTotals).reduce((sum, count) => sum + count, 0);
	return {
		total_activations: totalActivations,
		total_zazas: channelStats.reduce((sum, stats) => sum + stats.total_zazas, 0),
		total_zaza_ls: channelStats.reduce((sum, stats) => sum + stats.total_zaza_ls, 0),
		total_double_zazas: channelStats.reduce((sum, stats) => sum + stats.total_double_zazas, 0),
		channel_count: MOCK_CHANNELS.length,
		channel_totals: channelTotals,
		users,
		berts,
		hourly_timeline: hourly,
		first_person_per_bert: firstPersonPerBert,
		goldenzazabert_hall: hall.sort(
			(a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
		)
	};
}

function buildUserStats(username: string): UserStats {
	const channels: Record<string, UserChannelStats> = {};
	let globalTotal = 0;
	let globalZazas = 0;
	let globalZazaLs = 0;
	let globalDoubleZazas = 0;

	MOCK_CHANNELS.forEach((channel, index) => {
		if (index > 2) return;
		const channelStats = mockChannelStats[channel];
		if (!channelStats) return;
		const collected: Record<string, CollectedBert> = {};
		const missing: string[] = [];
		const active = channelStats.active_berts;
		let total = 0;
		let zazas = 0;
		let zazaLs = 0;
		let doubleZazas = 0;

		active.forEach((bert, offset) => {
			if ((offset + index) % 5 === 4) {
				missing.push(bert);
				return;
			}
			const count = Math.max(1, 18 - offset * 2 - index * 3 + wave(offset, index + 9, 6));
			const zazaCount = offset % 4 === 0 ? Math.max(1, Math.round(count * 0.3)) : 0;
			const zazaLCount = offset % 7 === 0 ? 1 : 0;
			const doubleCount = offset % 9 === 0 ? 1 : 0;
			collected[bert] = {
				count,
				zaza_count: zazaCount,
				zaza_l_count: zazaLCount,
				double_zaza_count: doubleCount,
				first_seen: iso(bootTime - (offset + 15 + index * 4) * DAY),
				last_seen: iso(bootTime - (offset + 1) * DAY - index * 2 * HOUR)
			};
			total += count;
			zazas += zazaCount;
			zazaLs += zazaLCount;
			doubleZazas += doubleCount;
		});

		channels[channel] = {
			total,
			total_zazas: zazas,
			total_zaza_ls: zazaLs,
			total_double_zazas: doubleZazas,
			daily_timeline: dailySeries(14, index + 21),
			hourly_timeline: hourlySeries(24, index + 31),
			collected,
			missing
		};
		globalTotal += total;
		globalZazas += zazas;
		globalZazaLs += zazaLs;
		globalDoubleZazas += doubleZazas;
	});

	return {
		username,
		global_total: globalTotal,
		global_zazas: globalZazas,
		global_zaza_ls: globalZazaLs,
		global_double_zazas: globalDoubleZazas,
		channels
	};
}

export const mockChannelStats: Record<string, ChannelStats> = {};
MOCK_CHANNELS.forEach((channel, index) => {
	mockChannelStats[channel] = buildChannelStats(channel, index);
});
// Recompute global from the channel fixtures above, keeping references in sync.
const mockGlobalValue: GlobalStats = buildGlobalStats();

export function buildMockUserStats(username: string): UserStats {
	return buildUserStats(username.toLowerCase());
}

// ---------------------------------------------------------------- emotes

export function buildMockEmotes(channel: string): Emote[] {
	return buildEmotes(channel);
}

function buildEmotes(channel: string): Emote[] {
	const baseNames = [
		'peepoCheer',
		'nt',
		'peepoBye',
		'zazabert',
		'bert',
		'beet',
		'beert',
		'bertbert',
		'Bort',
		'berd',
		'alert',
		'bigbert1',
		'bigbert2'
	];
	const extras = ['peepoHey', 'catJAM', 'Prayge', 'Clueless'];
	const items: Emote[] = [];
	for (const name of baseNames) {
		const item = emote(name);
		if (item) items.push({ ...item });
	}
	extras.forEach((name, index) => {
		items.push({ name, id: `01MOCK${channel.length}${index}EMOTEID000000` });
	});
	return items;
}

// ---------------------------------------------------------------- quotes

function buildQuote(
	number: number,
	text: string,
	html: string | null,
	addedBy: string,
	createdAt: string
): Quote {
	return { number, text, html: html ?? text, added_by: addedBy, created_at: createdAt };
}

function buildQuotes(): QuotesResponse {
	const bertId = MOCK_EMOTE_IDS.bert ?? '';
	const cheerId = MOCK_EMOTE_IDS.peepocheer ?? '';
	const sirQuotes: Quote[] = [
		buildQuote(1, 'Juan', null, 'Sir_Lysergium', '2026-03-01'),
		buildQuote(2, 'hopefully !quote should work correctly now', null, 'pizza_tm', '2026-03-01'),
		buildQuote(
			3,
			'we are not lost, we are taking the scenic route',
			null,
			'mod_user',
			'2026-03-04'
		),
		buildQuote(
			4,
			'golden zaza at 3am',
			`golden zaza at 3am <img class="emote" src="https://cdn.7tv.app/emote/${cheerId}/2x.webp" alt="peepoCheer" title="peepoCheer" loading="lazy">`,
			'night_owl',
			'2026-03-08'
		),
		buildQuote(5, 'just one more game', null, 'Sir_Lysergium', '2026-03-11'),
		buildQuote(
			6,
			'bert is a lifestyle',
			`bert is a lifestyle <img class="emote" src="https://cdn.7tv.app/emote/${bertId}/2x.webp" alt="bert" title="bert" loading="lazy">`,
			'bert_collector',
			'2026-03-15'
		),
		buildQuote(7, 'the counter never lies', null, 'mod_user', '2026-03-19'),
		buildQuote(8, 'stream starting in five minutes, as always', null, 'pizza_tm', '2026-03-22')
	];
	const pecthaQuotes: Quote[] = [
		buildQuote(1, 'this is fine', null, 'pectha', '2026-04-02'),
		buildQuote(2, 'who wrote this command', null, 'mod_user', '2026-04-05')
	];
	const channels: QuoteChannel[] = [
		{ name: 'sir_lysergium', count: sirQuotes.length, quotes: sirQuotes },
		{ name: 'pectha', count: pecthaQuotes.length, quotes: pecthaQuotes }
	];
	return {
		generated_at: iso(bootTime),
		total: sirQuotes.length + pecthaQuotes.length,
		channels
	};
}

// ---------------------------------------------------------------- docs

function buildDocs(): DocsResponse {
	const categories: CommandCategory[] = [
		{
			name: 'Fun',
			commands: [
				{
					name: 'bertcheck',
					description: 'Responds with a random bert for the channel.',
					usage: '!bertcheck',
					permission: 'Everyone',
					cooldown: '1m9s',
					examples: [{ input: '!bertcheck', output: 'bert' }]
				},
				{
					name: 'counter',
					description:
						"Manage counters for this channel. Use '{}' in the message to include the count.",
					usage:
						'!counter add <name> [message] | !counter remove <name> | !counter set <name> <value> | !counter list',
					permission: 'Moderator',
					cooldown: '10s',
					examples: [
						{
							input: '!counter add deaths i have died {} times',
							output: "Counter 'deaths' created. Use !deaths to increment it."
						},
						{
							input: '!counter set deaths 5',
							output: "Counter 'deaths' set to 5."
						},
						{ input: '!counter list', output: 'Counters: deaths (3), wins (7)' }
					]
				},
				{
					name: 'duel',
					description: 'Challenge another viewer and roll higher to win slices.',
					usage: '!duel <user>',
					permission: 'Everyone',
					examples: [{ input: '!duel alice', output: 'alice rolled 14, bob rolled 19. bob wins.' }]
				}
			]
		},
		{
			name: 'Quotes',
			commands: [
				{
					name: 'quote',
					description: 'Print a saved quote by number, or a random one.',
					usage: '!quote [number]',
					permission: 'Everyone',
					examples: [
						{ input: '!quote 2', output: 'Quote #2: hopefully !quote should work correctly now' },
						{ input: '!quote', output: 'Quote #5: just one more game' }
					]
				},
				{
					name: 'addquote',
					description: 'Save a message as a quote.',
					usage: '!addquote <text>',
					permission: 'Moderator',
					examples: []
				}
			]
		},
		{
			name: 'Games',
			commands: [
				{
					name: 'bertle',
					description: 'Play the daily bert guessing game in chat.',
					usage: '!bertle <guess>',
					permission: 'Everyone',
					examples: [{ input: '!bertle bert', output: 'Correct in 1 guess.' }]
				}
			]
		},
		{
			name: 'Utility',
			commands: [
				{
					name: 'ping',
					description: 'Check whether the bot is responding.',
					usage: '!ping',
					permission: 'Everyone',
					examples: []
				},
				{
					name: 'commands',
					description: 'List available commands.',
					usage: '!commands',
					permission: 'Everyone',
					examples: []
				}
			]
		}
	];

	const listeners: DocsResponse['listeners'] = [
		{
			name: 'bertcheck',
			description: 'Responds with a random bert for the channel.',
			permission: 'Everyone',
			cooldown: '1m9s'
		},
		{ name: 'url', description: 'Shows the title of posted links.', permission: 'Everyone' },
		{
			name: 'currency',
			description: 'Awards slices to users for chatting.',
			permission: 'Everyone',
			passive: true
		},
		{
			name: 'firsttimeberter',
			description: 'Announces the first time a user collects a bert.',
			permission: 'Everyone',
			cooldown: '5s'
		}
	];

	const permissionLevels: PermissionLevel[] = [
		{ name: 'Everyone', description: 'All viewers' },
		{ name: 'Moderator', description: 'Channel moderators and the broadcaster' },
		{ name: 'Broadcaster', description: 'The channel owner only' }
	];

	const totalCommands = categories.reduce((sum, category) => sum + category.commands.length, 0);
	return {
		generated_at: iso(bootTime),
		prefix: '!',
		total_commands: totalCommands,
		total_listeners: listeners.length,
		commands: categories,
		listeners,
		permission_levels: permissionLevels
	};
}

// ---------------------------------------------------------------- vote

const MOCK_VOTE_NAMES = [
	'barbertque',
	'beet',
	'bert',
	'BertFloyd',
	'BertRoss',
	'BigBert',
	'CineBert',
	'GrimreaBert',
	'PolarBert',
	'WinstonBertchill',
	'beert',
	'bort',
	'alBERTa',
	'Bertender',
	'BertjaminFranklin'
] as const;

export const mockVoteState: VoteResults = {
	total_ballots: 128,
	totals: Object.fromEntries(
		MOCK_VOTE_NAMES.map((name, index) => [name, 140 - index * 7 - (index % 3) * 4])
	),
	appearances: Object.fromEntries(MOCK_VOTE_NAMES.map((name, index) => [name, 56 - index * 2])),
	voters: ['alice', 'bob', 'carol', 'dave']
};

export function submitMockVote(voter: string, ranking: string[]): void {
	const cleanVoter = voter.trim();
	if (!cleanVoter) {
		throw new ApiError('voter is required', 400, { error: 'voter is required' });
	}
	const cleanRanking = ranking.map((name) => name.trim()).filter(Boolean);
	if (cleanRanking.length < 2 || new Set(cleanRanking).size !== cleanRanking.length) {
		throw new ApiError('ranking needs at least two distinct names', 400, {
			error: 'ranking needs at least two distinct names'
		});
	}
	if (cleanRanking.length > 32) {
		throw new ApiError('ranking has too many names', 400, { error: 'ranking has too many names' });
	}
	mockVoteState.total_ballots += 1;
	cleanRanking.forEach((name, index) => {
		mockVoteState.totals[name] = (mockVoteState.totals[name] ?? 0) + (cleanRanking.length - 1 - index);
		mockVoteState.appearances[name] = (mockVoteState.appearances[name] ?? 0) + 1;
	});
	if (!mockVoteState.voters.includes(cleanVoter)) {
		mockVoteState.voters = [...mockVoteState.voters, cleanVoter];
	}
}

// ---------------------------------------------------------------- place

export const MOCK_PLACE_SIZE = 1000;

export interface MockPlaceState {
	revision: number;
	cooldownMs: number;
	user: PlaceUser;
	pixels: Map<string, number>;
	events: PlacePixelEvent[];
}

const mockPlaceBaseTime = bootTime;

function seedPlacePattern(pixels: Map<string, number>): void {
	// A few flat blocks so the canvas has visible content in mock mode.
	const fillRect = (x0: number, y0: number, w: number, h: number, color: number) => {
		for (let y = y0; y < y0 + h; y += 1) {
			for (let x = x0; x < x0 + w; x += 1) {
				pixels.set(`${x},${y}`, color);
			}
		}
	};
	fillRect(470, 470, 60, 60, 4);
	fillRect(490, 490, 20, 20, 2);
	fillRect(330, 620, 90, 12, 13);
	fillRect(580, 380, 12, 80, 7);
	fillRect(430, 360, 140, 6, 29);
	fillRect(430, 366, 6, 60, 29);
	fillRect(564, 366, 6, 60, 29);
}

function emptyColorCounts(): number[] {
	return Array.from({ length: MOCK_PALETTE.length }, () => 0);
}

const seededPixels = new Map<string, number>();
seedPlacePattern(seededPixels);

export const mockPlaceState: MockPlaceState = {
	revision: 1257,
	cooldownMs: 2000,
	user: {
		id: 'anon-mock-user',
		name: 'Mock Painter',
		pixels: 0,
		next_place_at_ms: 0,
		color_counts: emptyColorCounts()
	},
	pixels: seededPixels,
	events: Array.from(seededPixels.entries())
		.slice(0, 24)
		.map(([key, color], index) => {
			const [x = 0, y = 0] = key.split(',').map(Number);
			return {
				rev: 1234 + index,
				user: 'anon-seed',
				x,
				y,
				color,
				ts: iso(mockPlaceBaseTime - (24 - index) * 3 * MINUTE)
			};
		})
};

export function currentPlaceUser(): PlaceUser {
	return {
		...mockPlaceState.user,
		color_counts: [...mockPlaceState.user.color_counts]
	};
}

export function placeCanvasInfo(): PlaceCanvasInfo {
	return {
		width: MOCK_PLACE_SIZE,
		height: MOCK_PLACE_SIZE,
		revision: mockPlaceState.revision
	};
}

export function buildPlaceMe(): PlaceMeResponse {
	const now = Date.now();
	return {
		user: currentPlaceUser(),
		palette: MOCK_PALETTE,
		canvas: placeCanvasInfo(),
		cooldown_ms: mockPlaceState.cooldownMs,
		server_time_ms: now,
		next_place_at_ms: mockPlaceState.user.next_place_at_ms
	};
}

export function placeMockPixel(x: number, y: number, color: number): PlacePixelEvent {
	if (
		!Number.isInteger(x) ||
		!Number.isInteger(y) ||
		!Number.isInteger(color) ||
		x < 0 ||
		y < 0 ||
		x >= MOCK_PLACE_SIZE ||
		y >= MOCK_PLACE_SIZE ||
		color < 0 ||
		color >= MOCK_PALETTE.length
	) {
		throw new ApiError('invalid pixel coordinates or color', 400, {
			error: 'invalid pixel coordinates or color'
		});
	}

	const now = Date.now();
	if (mockPlaceState.user.next_place_at_ms > now) {
		const retry = mockPlaceState.user.next_place_at_ms - now;
		const body: PlaceCooldownError = {
			error: 'cooldown',
			message: 'Cooldown active. Wait before placing again.',
			next_place_at_ms: mockPlaceState.user.next_place_at_ms,
			server_time_ms: now,
			retry_after_ms: retry
		};
		throw new ApiError(body.message, 429, body);
	}

	mockPlaceState.revision += 1;
	const event: PlacePixelEvent = {
		rev: mockPlaceState.revision,
		user: mockPlaceState.user.id,
		x,
		y,
		color,
		ts: iso(now)
	};
	mockPlaceState.pixels.set(`${x},${y}`, color);
	mockPlaceState.events = [event, ...mockPlaceState.events].slice(0, 100);
	mockPlaceState.user.pixels += 1;
	mockPlaceState.user.next_place_at_ms = now + mockPlaceState.cooldownMs;
	mockPlaceState.user.color_counts[color] = (mockPlaceState.user.color_counts[color] ?? 0) + 1;
	return event;
}

export function buildPlaceStats(): PlaceStats {
	const events = mockPlaceState.events;
	const latest = events[0] ?? {
		rev: mockPlaceState.revision,
		user: 'anon-mock-user',
		x: 0,
		y: 0,
		color: 27,
		ts: iso(bootTime)
	};
	const oldest = events[events.length - 1] ?? latest;
	const colorCounts = emptyColorCounts();
	for (const color of mockPlaceState.pixels.values()) {
		colorCounts[color] = (colorCounts[color] ?? 0) + 1;
	}
	const colors = MOCK_PALETTE.map((color, index) => ({
		...color,
		index,
		count: colorCounts[index] ?? 0
	}));
	const topUsers = [
		{ id: mockPlaceState.user.id, pixels: mockPlaceState.user.pixels },
		{ id: 'anon-seed', pixels: mockPlaceState.events.length }
	].sort((a, b) => b.pixels - a.pixels);
	const leading = colors.reduce(
		(best, item) => (item.count > best.count ? item : best),
		colors[0] ?? { name: 'Black', hex: '#000000', index: 27, count: 0 }
	);
	const detail = {
		x: latest.x,
		y: latest.y,
		color: latest.color,
		color_name: MOCK_PALETTE[latest.color]?.name ?? 'Black',
		changes: 1,
		since: latest.ts,
		age_seconds: Math.max(0, Math.round((Date.now() - new Date(latest.ts).getTime()) / 1000)),
		user: latest.user
	};
	return {
		revision: mockPlaceState.revision,
		generated_at: iso(Date.now()),
		total_placements: mockPlaceState.revision,
		unique_pixels: mockPlaceState.pixels.size,
		total_users: topUsers.length,
		colors,
		top_users: topUsers,
		color_leaders: [
			{
				...leading,
				total: leading.count,
				user: mockPlaceState.user.id,
				count: mockPlaceState.user.pixels
			}
		],
		first_pixel: oldest,
		last_pixel: latest,
		most_changed_pixel: detail,
		longest_surviving_pixel: detail,
		recent_events: events.slice(0, 20)
	};
}

// ---------------------------------------------------------------- panel

const INITIAL_COMMANDS: PanelToggleItem[] = [
	{
		name: 'quote',
		description: 'Print a saved quote by number, or a random one.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'bertcheck',
		description: 'Responds with a random bert for the channel.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'counter',
		description: "Manage counters for this channel. Use '{}' to include the count.",
		enabled: true,
		can_disable: true
	},
	{
		name: 'duel',
		description: 'Challenge another viewer and roll higher to win slices.',
		enabled: false,
		can_disable: true
	},
	{
		name: 'predict',
		description: 'Open and resolve channel predictions.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'rnn',
		description: 'Generate a random number.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'voteban',
		description: 'Start a vote to ban a viewer.',
		enabled: false,
		can_disable: false
	},
	{
		name: 'shutdown',
		description: 'Core maintenance command.',
		enabled: true,
		can_disable: false
	}
];

const INITIAL_LISTENERS: PanelToggleItem[] = [
	{
		name: 'bertcheck',
		description: 'Responds with a random bert for the channel.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'bertcheckcheck',
		description: 'Responds with bertcheck.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'url',
		description: 'Shows the title of posted links.',
		enabled: true,
		can_disable: true
	},
	{
		name: 'currency',
		description: 'Awards slices to users for chatting.',
		enabled: true,
		can_disable: false
	},
	{
		name: 'firsttimeberter',
		description: 'Announces the first time a user collects a bert.',
		enabled: false,
		can_disable: true
	},
	{
		name: 'pings',
		description: 'Replies when the bot is mentioned.',
		enabled: true,
		can_disable: true
	}
];

const mockPanelCommands: Record<string, PanelToggleItem[]> = {};
const mockPanelListeners: Record<string, PanelToggleItem[]> = {};

for (const channel of ['sir_lysergium', 'pizza_tm'] as const) {
	mockPanelCommands[channel] = INITIAL_COMMANDS.map((item) => ({
		...item,
		enabled: channel === 'pizza_tm' && item.name === 'rnn' ? false : item.enabled
	}));
	mockPanelListeners[channel] = INITIAL_LISTENERS.map((item) => ({
		...item,
		enabled: channel === 'pizza_tm' && item.name === 'pings' ? false : item.enabled
	}));
}

export const MOCK_AUTH_CHANNELS = ['sir_lysergium', 'pizza_tm'] as const;

export function panelCommandsFor(channel: string): PanelToggleItem[] {
	return mockPanelCommands[channel] ?? [];
}

export function panelListenersFor(channel: string): PanelToggleItem[] {
	return mockPanelListeners[channel] ?? [];
}

export interface MockBertUserState {
	username: string;
	logs: PanelBertLogEntry[];
}

export interface MockBertChannelState {
	berts: string[];
	users: MockBertUserState[];
}

const MOCK_PANEL_USERS: Record<string, string[]> = {
	sir_lysergium: ['alice', 'bob', 'carol', 'dave'],
	pizza_tm: ['alice', 'erin', 'frank']
};

function buildBertChannelState(channel: string): MockBertChannelState {
	const usernames = MOCK_PANEL_USERS[channel] ?? ['alice'];
	const users: MockBertUserState[] = usernames.map((username, userIndex) => {
		const entryCount = 6 + userIndex * 2;
		const logs: PanelBertLogEntry[] = [];
		for (let i = 0; i < entryCount; i += 1) {
			const bert = MOCK_BERTS[(i + userIndex * 3) % MOCK_BERTS.length] ?? 'bert';
			const timestamp = bootTime - (i * 13 + userIndex * 17) * MINUTE + (userIndex === 2 ? 2 * HOUR : 0);
			logs.push({
				bert,
				timestamp: iso(timestamp),
				is_zaza: i % 4 === 0,
				is_zaza_l: i % 7 === 0,
				double_zaza: i % 11 === 0
			});
		}
		logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
		return { username, logs };
	});
	return { berts: [...MOCK_BERTS], users };
}

export const mockBertChannels: Record<string, MockBertChannelState> = {
	sir_lysergium: buildBertChannelState('sir_lysergium'),
	pizza_tm: buildBertChannelState('pizza_tm')
};

function recordsFor(logs: PanelBertLogEntry[]): PanelBertRecord[] {
	const map = new Map<string, PanelBertRecord>();
	for (const entry of logs) {
		const existing = map.get(entry.bert);
		if (existing) {
			existing.count += 1;
			existing.zazas += entry.is_zaza ? 1 : 0;
			existing.zaza_ls += entry.is_zaza_l ? 1 : 0;
			existing.double_zazas += entry.double_zaza ? 1 : 0;
			if (new Date(entry.timestamp).getTime() < new Date(existing.first_seen).getTime()) {
				existing.first_seen = entry.timestamp;
			}
			if (new Date(entry.timestamp).getTime() > new Date(existing.last_seen).getTime()) {
				existing.last_seen = entry.timestamp;
			}
			continue;
		}
		map.set(entry.bert, {
			bert: entry.bert,
			count: 1,
			zazas: entry.is_zaza ? 1 : 0,
			zaza_ls: entry.is_zaza_l ? 1 : 0,
			double_zazas: entry.double_zaza ? 1 : 0,
			first_seen: entry.timestamp,
			last_seen: entry.timestamp
		});
	}
	return [...map.values()].sort(
		(a, b) => b.count - a.count || a.bert.localeCompare(b.bert)
	);
}

function summarizeUser(user: MockBertUserState): PanelBertUserSummary {
	const records = recordsFor(user.logs);
	const total = records.reduce((sum, record) => sum + record.count, 0);
	const zazas = records.reduce((sum, record) => sum + record.zazas, 0);
	const zazaLs = records.reduce((sum, record) => sum + record.zaza_ls, 0);
	const doubleZazas = records.reduce((sum, record) => sum + record.double_zazas, 0);
	const latest = user.logs.reduce<string | undefined>((best, entry) => {
		if (!best) return entry.timestamp;
		return new Date(entry.timestamp).getTime() > new Date(best).getTime() ? entry.timestamp : best;
	}, undefined);
	const summary: PanelBertUserSummary = {
		username: user.username,
		total,
		zazas,
		zaza_ls: zazaLs,
		double_zazas: doubleZazas,
		log_entries: user.logs.length
	};
	if (latest) summary.last_seen = latest;
	return summary;
}

function logBounds(logs: PanelBertLogEntry[]): { start?: string; end?: string } {
	if (logs.length === 0) return {};
	let start = logs[0]?.timestamp ?? '';
	let end = start;
	for (const entry of logs) {
		const value = new Date(entry.timestamp).getTime();
		if (value < new Date(start).getTime()) start = entry.timestamp;
		if (value > new Date(end).getTime()) end = entry.timestamp;
	}
	return { start, end };
}

export function buildPanelBertOverview(channel: string): PanelBertOverview {
	const state = mockBertChannels[channel];
	if (!state) {
		throw new ApiError('channel not found', 404, { error: 'channel not found' });
	}
	const users = state.users
		.map(summarizeUser)
		.sort((a, b) => a.username.localeCompare(b.username));
	const allLogs = state.users.flatMap((user) => user.logs);
	const bounds = logBounds(allLogs);
	const overview: PanelBertOverview = {
		channel,
		berts: [...state.berts],
		total_activations: allLogs.length,
		user_count: users.length,
		log_entries: allLogs.length,
		users
	};
	if (bounds.start) overview.log_starts = bounds.start;
	if (bounds.end) overview.log_ends = bounds.end;
	return overview;
}

export function buildPanelBertUser(
	channel: string,
	username: string,
	limit: number
): PanelBertUserResponse {
	const state = mockBertChannels[channel];
	if (!state) {
		throw new ApiError('channel not found', 404, { error: 'channel not found' });
	}
	const user = state.users.find((item) => item.username === username.toLowerCase());
	if (!user) {
		throw new ApiError('user not found', 404, { error: 'user not found' });
	}
	const records = recordsFor(user.logs);
	const total = records.reduce((sum, record) => sum + record.count, 0);
	const zazas = records.reduce((sum, record) => sum + record.zazas, 0);
	const zazaLs = records.reduce((sum, record) => sum + record.zaza_ls, 0);
	const doubleZazas = records.reduce((sum, record) => sum + record.double_zazas, 0);
	const channelLogEntries = state.users.reduce((sum, item) => sum + item.logs.length, 0);
	const bounds = logBounds(user.logs);
	const response: PanelBertUserResponse = {
		username: user.username,
		total,
		zazas,
		zaza_ls: zazaLs,
		double_zazas: doubleZazas,
		records,
		log: user.logs.slice(0, Math.max(1, Math.min(500, limit))),
		log_entries: user.logs.length,
		channel_log_entries: channelLogEntries
	};
	if (bounds.start) response.log_starts = bounds.start;
	if (bounds.end) response.log_ends = bounds.end;
	return response;
}

export function purgeMockBert(
	channel: string,
	username: string,
	fromMs: number,
	untilMs: number,
	partial: boolean,
	approximate: boolean,
	count: number
): {
	removed: number;
	removed_by_bert: CountMap;
	partial: boolean;
	approximate: boolean;
	user_removed: boolean;
	warnings: string[];
	log_starts?: string;
} {
	const state = mockBertChannels[channel];
	if (!state) {
		throw new ApiError('channel not found', 404, { error: 'channel not found' });
	}
	const user = state.users.find((item) => item.username === username.toLowerCase());
	if (!user) {
		throw new ApiError('user not found', 404, { error: 'user not found' });
	}

	const matching = user.logs.filter((entry) => {
		const when = new Date(entry.timestamp).getTime();
		return approximate || (when >= fromMs && when <= untilMs);
	});
	const limit = count > 0 ? Math.min(count, matching.length) : matching.length;
	const toRemove = new Set(matching.slice(0, limit));
	const removedByBert: CountMap = {};
	let removed = 0;
	for (const entry of user.logs) {
		if (!toRemove.has(entry)) continue;
		removed += 1;
		removedByBert[entry.bert] = (removedByBert[entry.bert] ?? 0) + 1;
	}
	user.logs = user.logs.filter((entry) => !toRemove.has(entry));
	const userRemoved = user.logs.length === 0;
	if (userRemoved) {
		state.users = state.users.filter((item) => item.username !== user.username);
	}
	const warnings: string[] = [];
	if (removed === 0) {
		warnings.push('No matching log entries in the selected range.');
	}
	if (userRemoved) {
		warnings.push('The user has no remaining bert entries in this channel.');
	}
	const bounds = logBounds(state.users.flatMap((item) => item.logs));
	const response: {
		removed: number;
		removed_by_bert: CountMap;
		partial: boolean;
		approximate: boolean;
		user_removed: boolean;
		warnings: string[];
		log_starts?: string;
	} = {
		removed,
		removed_by_bert: removedByBert,
		partial,
		approximate,
		user_removed: userRemoved,
		warnings
	};
	if (bounds.start) response.log_starts = bounds.start;
	return response;
}

export function deleteMockBertUser(channel: string, username: string): { removed: number } {
	const state = mockBertChannels[channel];
	if (!state) {
		throw new ApiError('channel not found', 404, { error: 'channel not found' });
	}
	const user = state.users.find((item) => item.username === username.toLowerCase());
	if (!user) {
		throw new ApiError('user not found', 404, { error: 'user not found' });
	}
	const removed = user.logs.length;
	state.users = state.users.filter((item) => item.username !== user.username);
	return { removed };
}

// ---------------------------------------------------------------- auth

export const mockAuthMe: AuthMeResponse = {
	username: 'mock_moderator',
	display_name: 'Mock Moderator',
	channels: [...MOCK_AUTH_CHANNELS]
};

// ---------------------------------------------------------------- exports

export const mockSummary: SiteSummary = buildSummary();
export const mockGlobal: GlobalStats = mockGlobalValue;
export const mockQuotes: QuotesResponse = buildQuotes();
export const mockDocs: DocsResponse = buildDocs();

// ---------------------------------------------------------------- panel quotes

const mockPanelQuoteState: Record<string, PanelQuote[]> = {
	sir_lysergium: (mockQuotes.channels.find((channel) => channel.name === 'sir_lysergium')?.quotes ?? []).map(
		(quote) => ({
			number: quote.number,
			text: quote.text,
			added_by: quote.added_by,
			created_at: quote.created_at
		})
	),
	pizza_tm: []
};

function mockPanelQuotesFor(channel: string): PanelQuote[] {
	const list = mockPanelQuoteState[channel];
	if (!list) throw new ApiError('channel not found', 404, { error: 'channel not found' });
	return list;
}

function clonePanelQuote(quote: PanelQuote): PanelQuote {
	return { ...quote };
}

function renumberPanelQuotes(list: PanelQuote[]) {
	list.forEach((quote, index) => {
		quote.number = index + 1;
	});
}

function mockPanelQuotesResponse(channel: string): PanelQuotesResponse {
	const list = mockPanelQuotesFor(channel);
	return { channel, count: list.length, quotes: list.map(clonePanelQuote) };
}

export function getMockPanelQuotes(channel: string): PanelQuotesResponse {
	return mockPanelQuotesResponse(channel);
}

export function addMockPanelQuote(
	channel: string,
	text: string,
	addedBy = '',
	createdAt = ''
): PanelQuote {
	const list = mockPanelQuotesFor(channel);
	const trimmed = text.trim();
	if (!trimmed) throw new ApiError('text is required', 400, { error: 'text is required' });
	const quote: PanelQuote = {
		number: list.length + 1,
		text: trimmed,
		added_by: addedBy.trim(),
		created_at: createdAt.trim() || new Date().toISOString().slice(0, 10)
	};
	list.push(quote);
	return clonePanelQuote(quote);
}

export function updateMockPanelQuote(
	channel: string,
	number: number,
	changes: { text?: string; added_by?: string; created_at?: string }
): PanelQuote {
	const list = mockPanelQuotesFor(channel);
	const quote = list.find((item) => item.number === number);
	if (!quote) throw new ApiError('quote not found', 400, { error: 'quote not found' });
	if (changes.text !== undefined) {
		const trimmed = changes.text.trim();
		if (!trimmed) throw new ApiError('text cannot be empty', 400, { error: 'text cannot be empty' });
		quote.text = trimmed;
	}
	if (changes.added_by !== undefined) quote.added_by = changes.added_by.trim();
	if (changes.created_at !== undefined && changes.created_at.trim()) {
		quote.created_at = changes.created_at.trim();
	}
	return clonePanelQuote(quote);
}

export function deleteMockPanelQuote(
	channel: string,
	number: number
): { removed: number; remaining: number } {
	const list = mockPanelQuotesFor(channel);
	const index = list.findIndex((item) => item.number === number);
	if (index === -1) throw new ApiError('quote not found', 400, { error: 'quote not found' });
	list.splice(index, 1);
	renumberPanelQuotes(list);
	return { removed: 1, remaining: list.length };
}

export function reorderMockPanelQuotes(channel: string, order: number[]): PanelQuotesResponse {
	const list = mockPanelQuotesFor(channel);
	const valid =
		order.length === list.length &&
		new Set(order).size === order.length &&
		order.every((number) => Number.isInteger(number) && number >= 1 && number <= list.length);
	if (!valid) throw new ApiError('invalid quote order', 400, { error: 'invalid quote order' });
	const byNumber = new Map(list.map((quote) => [quote.number, quote]));
	const next = order.map((number) => byNumber.get(number)).filter((quote): quote is PanelQuote => Boolean(quote));
	if (next.length !== list.length) {
		throw new ApiError('invalid quote order', 400, { error: 'invalid quote order' });
	}
	renumberPanelQuotes(next);
	mockPanelQuoteState[channel] = next;
	return mockPanelQuotesResponse(channel);
}
