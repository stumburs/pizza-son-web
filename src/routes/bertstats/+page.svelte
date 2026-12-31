<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import Button from '#lib/components/Button.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import Combobox from '#lib/components/Combobox.svelte';
	import type { ComboboxOption } from '#lib/components/combobox';
	import DataTable from '#lib/components/DataTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import HoverEmotes from '#lib/components/HoverEmotes.svelte';
	import Link from '#lib/components/Link.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Section from '#lib/components/Section.svelte';
	import Stat from '#lib/components/Stat.svelte';
	import StatGrid from '#lib/components/StatGrid.svelte';
	import TabPanel from '#lib/components/TabPanel.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import type { TabItem } from '#lib/components/tabs';
	import type { TableRowData } from '#lib/components/table';
	import { fetchChannelStats, fetchEmotes, fetchGlobalStats, fetchUserStats } from '#lib/api/endpoints';
	import { subscribeLiveFeed } from '#lib/api/streams';
	import type {
		BertUnlockEvent,
		ChannelStats,
		Emote,
		GlobalStats,
		UserChannelStats,
		UserStats
	} from '#lib/api/types';
	import {
		buildDailySeries,
		buildLast24Hours,
		buildTimelineSeries,
		emoteIdsForBert,
		emoteUrl,
		flattenFirstDiscover,
		normalizeEmotes,
		sortCountMap,
		sortGoldenzaza,
		type FirstDiscoverEntry
	} from '#lib/utils/data';
	import {
		formatDate,
		formatDateTime,
		formatNumber,
		formatTime,
		pluralize
	} from '#lib/utils/format';

	const ZAZA_EMOTE_URL = 'https://cdn.7tv.app/emote/01JBHY1T7RWKHNMC4TV7C7A54T/4x.webp';
	const ZAZA_L_EMOTE_URL = 'https://cdn.7tv.app/emote/01KRRDPG9MCPC4NEAHJSBQDPPY/4x.webp';
	const GOLDENZAZA_EMOTE_URL = 'https://cdn.7tv.app/emote/01JR8Z264728TQCYYABN2902KH/4x.webp';
	const PREVIEW_LIMIT = 10;
	const GOLDENZAZA_CHECK_CHANCE = 1 / 20000;

	interface FeedItem {
		id: number;
		username: string;
		channel: string;
		bert: string;
		emotes: string[];
		isZaza: boolean;
		isZazaL: boolean;
		time: string;
	}

	const tabs: TabItem[] = [
		{ id: 'global', label: 'Global' },
		{ id: 'channel', label: 'Channel' },
		{ id: 'user', label: 'User' },
		{ id: 'goldenzaza', label: 'Goldenzaza', labelImage: GOLDENZAZA_EMOTE_URL }
	];

	let activeTab = $state('global');

	// Global data and lookup lists
	let globalData = $state<GlobalStats | null>(null);
	let globalLoading = $state(true);
	let globalError = $state('');
	let globalRequest = 0;
	let emoteMapsByChannel = $state<Record<string, Record<string, string>>>({});

	function countDetail(count: number): string {
		return `${formatNumber(count)} ${pluralize(count, 'bert')}`;
	}

	function formatChance(chance: number): string {
		if (chance <= 0) return '0%';
		const percent = chance * 100;
		if (percent >= 0.01) return `${percent.toFixed(2)}%`;
		return `${percent.toExponential(2)}%`;
	}

	const channelOptions = $derived.by<ComboboxOption[]>(() =>
		globalData
			? sortCountMap(globalData.channel_totals).map(({ name, count }) => ({
					value: name,
					label: name,
					detail: countDetail(count)
				}))
			: []
	);
	const userOptions = $derived.by<ComboboxOption[]>(() =>
		globalData
			? sortCountMap(globalData.users).map(({ name, count }) => ({
					value: name,
					label: name,
					detail: countDetail(count)
				}))
			: []
	);

	// Channel lookup
	let channelQuery = $state('');
	let channelData = $state<ChannelStats | null>(null);
	let channelEmotes = $state<Emote[]>([]);
	let channelLoading = $state(false);
	let channelError = $state('');
	let channelRequest = 0;
	let channelAttempt = '';
	let channelBertsExpanded = $state(false);
	let channelBertsPreviewEl = $state<HTMLDivElement>();
	let channelDiscoveriesExpanded = $state(false);
	let channelDiscoveriesPreviewEl = $state<HTMLDivElement>();

	// User lookup
	let userQuery = $state('');
	let userData = $state<UserStats | null>(null);
	let userChannel = $state('');
	let userEmotes = $state<Emote[]>([]);
	let userLoading = $state(false);
	let userError = $state('');
	let userRequest = 0;
	let userEmoteRequest = 0;
	let userAttempt = '';
	let missingExpanded = $state(false);
	let collectedExpanded = $state(false);
	let missingPreviewEl = $state<HTMLDivElement>();
	let collectedPreviewEl = $state<HTMLDivElement>();

	// Live feed
	let feedItems = $state<FeedItem[]>([]);
	let feedStatus = $state<'connecting' | 'open' | 'error'>('connecting');
	let feedId = 0;
	let emoteMemory: Record<string, string> = {};

	async function loadGlobal() {
		const id = ++globalRequest;
		globalLoading = true;
		globalError = '';
		try {
			const data = await fetchGlobalStats();
			if (id !== globalRequest) return;
			const discoveryChannels = flattenFirstDiscover(data.first_person_per_bert)
				.slice(0, 15)
				.map((entry) => entry.channel);
			const channels = [...Object.keys(data.channel_totals ?? {}), ...discoveryChannels];
			const maps = await fetchChannelEmoteMaps(channels);
			if (id !== globalRequest) return;
			emoteMapsByChannel = maps;
			globalData = data;
		} catch (err) {
			if (id !== globalRequest) return;
			globalError = err instanceof Error ? err.message : 'Could not load global stats.';
		} finally {
			if (id === globalRequest) globalLoading = false;
		}
	}

	function rememberEmotes(emotes: Emote[]) {
		for (const emote of emotes) {
			if (emote.name && emote.id) emoteMemory[emote.name.toLowerCase()] = emote.id;
		}
	}

	async function fetchChannelEmoteMaps(
		channels: string[]
	): Promise<Record<string, Record<string, string>>> {
		const unique = [...new Set(channels.map((channel) => channel.trim()).filter(Boolean))];
		const results = await Promise.all(
			unique.map(async (channel) => {
				try {
					const emotes = await fetchEmotes(channel);
					rememberEmotes(emotes);
					return [channel, normalizeEmotes(emotes)] as const;
				} catch {
					return [channel, {}] as const;
				}
			})
		);
		const maps: Record<string, Record<string, string>> = {};
		for (const [channel, map] of results) {
			maps[channel.toLowerCase()] = map;
		}
		return maps;
	}

	function emoteIdsFromAnyChannel(bert: string, maps: Record<string, Record<string, string>>): string[] {
		for (const emoteMap of Object.values(maps)) {
			const ids = emoteIdsForBert(bert, emoteMap);
			if (ids.length > 0) return ids;
		}
		return [];
	}

	async function loadChannel(name: string, force = false) {
		const query = name.trim();
		if (!query) {
			channelError = 'Enter a channel name.';
			return;
		}
		if (!force && channelData && channelAttempt === query.toLowerCase() && channelError === '') return;
		const id = ++channelRequest;
		channelAttempt = query.toLowerCase();
		channelLoading = true;
		channelError = '';
		try {
			const [stats, emotes] = await Promise.all([
				fetchChannelStats(query),
				fetchEmotes(query).catch(() => [] as Emote[])
			]);
			if (id !== channelRequest) return;
			channelData = stats;
			channelEmotes = emotes;
			rememberEmotes(emotes);
		} catch (err) {
			if (id !== channelRequest) return;
			channelData = null;
			channelEmotes = [];
			channelError = err instanceof Error ? err.message : 'Could not load channel stats.';
		} finally {
			if (id === channelRequest) channelLoading = false;
		}
	}

	async function loadUser(name: string, force = false) {
		const query = name.trim();
		if (!query) {
			userError = 'Enter a username.';
			return;
		}
		if (!force && userData && userAttempt === query.toLowerCase() && userError === '') return;
		const id = ++userRequest;
		userAttempt = query.toLowerCase();
		userLoading = true;
		userError = '';
		try {
			const stats = await fetchUserStats(query);
			if (id !== userRequest) return;
			userData = stats;
			const channels = Object.entries(stats.channels).sort((a, b) => b[1].total - a[1].total);
			const nextChannel = channels[0]?.[0] ?? '';
			userChannel = nextChannel;
			userEmotes = [];
		} catch (err) {
			if (id !== userRequest) return;
			userData = null;
			userChannel = '';
			userEmotes = [];
			userError = err instanceof Error ? err.message : 'Could not load user stats.';
		} finally {
			if (id === userRequest) userLoading = false;
		}
	}

	// Fetch emotes for whichever user channel is selected.
	$effect(() => {
		const channel = userChannel;
		if (!userData || !channel) return;
		const id = ++userEmoteRequest;
		void fetchEmotes(channel)
			.then((emotes) => {
				if (id !== userEmoteRequest) return;
				userEmotes = emotes;
				rememberEmotes(emotes);
			})
			.catch(() => {
				if (id === userEmoteRequest) userEmotes = [];
			});
	});

	function clearChannel() {
		channelQuery = '';
		channelData = null;
		channelEmotes = [];
		channelError = '';
		channelAttempt = '';
		channelRequest += 1;
		channelLoading = false;
	}

	function clearUser() {
		userQuery = '';
		userData = null;
		userChannel = '';
		userEmotes = [];
		userError = '';
		userAttempt = '';
		userRequest += 1;
		userEmoteRequest += 1;
		userLoading = false;
	}

	function applyQuery(searchParams: URLSearchParams) {
		const tab = searchParams.get('tab');
		if (tab === 'channel') {
			activeTab = 'channel';
			const channel = searchParams.get('channel')?.trim();
			if (channel) {
				channelQuery = channel;
				void loadChannel(channel);
			}
		} else if (tab === 'user') {
			activeTab = 'user';
			const user = searchParams.get('user')?.trim();
			if (user) {
				userQuery = user;
				void loadUser(user);
			}
		} else if (tab === 'goldenzaza') {
			activeTab = 'goldenzaza';
		} else if (tab === 'global') {
			activeTab = 'global';
		}
	}

	afterNavigate(({ to }) => {
		if (to?.url) applyQuery(to.url.searchParams);
	});

	onMount(() => {
		void loadGlobal();
		const unsubscribe = subscribeLiveFeed(
			(event: BertUnlockEvent) => {
				let ids: string[] = [];
				if (event.emote_ids && event.emote_ids.length > 0) ids = event.emote_ids;
				else if (event.emote_id) ids = [event.emote_id];
				else ids = emoteIdsForBert(event.bert, emoteMemory);

				feedItems = [
					{
						id: ++feedId,
						username: event.username,
						channel: event.channel,
						bert: event.bert,
						emotes: ids,
						isZaza: event.is_zaza,
						isZazaL: event.is_zaza_l,
						time: formatTime(new Date().toISOString())
					},
					...feedItems
				].slice(0, 25);
			},
			(status) => {
				feedStatus = status;
			}
		);
		return unsubscribe;
	});

	// ---------------------------------------------------------------- derived data

	const globalTopUsers = $derived(
		globalData
			? sortCountMap(globalData.users, 10).map<TableRowData>((entry, index) => ({
					cells: [
						{ text: String(index + 1) },
						{
							text: entry.name,
							href: `?tab=user&user=${encodeURIComponent(entry.name)}`,
							linkVariant: 'strong'
						},
						{ text: formatNumber(entry.count) }
					]
				}))
			: []
	);

	const globalTopBerts = $derived(
		globalData
			? sortCountMap(globalData.berts, 10).map<TableRowData>((entry, index) => {
					const emoteIds = emoteIdsFromAnyChannel(entry.name, emoteMapsByChannel);
					const bertCell =
						emoteIds.length > 0
							? { text: entry.name, emotes: emoteIds.map(emoteUrl) }
							: { text: entry.name };
					return {
						cells: [
							{ text: String(index + 1) },
							bertCell,
							{ text: formatNumber(entry.count) }
						]
					};
				})
			: []
	);

	const globalCumulative = $derived(
		globalData ? buildTimelineSeries(globalData.hourly_timeline, globalData.total_activations) : []
	);

	function discoveryRows(
		entries: FirstDiscoverEntry[],
		withChannel: boolean,
		emoteMapFor: (entry: FirstDiscoverEntry) => Record<string, string>
	): TableRowData[] {
		return entries.map((entry) => {
			const emoteIds = emoteIdsForBert(entry.bert, emoteMapFor(entry));
			const bertCell =
				emoteIds.length > 0
					? { text: entry.bert, emotes: emoteIds.map(emoteUrl) }
					: { text: entry.bert };
			return {
				cells: [
					bertCell,
					{
						text: entry.user,
						href: `?tab=user&user=${encodeURIComponent(entry.user)}`,
						linkVariant: 'strong' as const
					},
					...(withChannel
						? [
								{
									text: `#${entry.channel}`,
									href: `?tab=channel&channel=${encodeURIComponent(entry.channel)}`,
									linkVariant: 'strong' as const
								}
							]
						: []),
					{ text: formatDate(entry.timestamp) }
				]
			};
		});
	}

	const globalDiscoveries = $derived(
		discoveryRows(
			flattenFirstDiscover(globalData?.first_person_per_bert).slice(0, 15),
			true,
			(entry) => emoteMapsByChannel[entry.channel.toLowerCase()] ?? {}
		)
	);

	const goldenzaRows = $derived(
		sortGoldenzaza(globalData?.goldenzazabert_hall).map<TableRowData>((event, index) => ({
			cells: [
				{ text: String(index + 1) },
				{ text: event.username, href: `?tab=user&user=${encodeURIComponent(event.username)}` },
				{
					text: event.channel ? `#${event.channel.toLowerCase()}` : '-',
					href: event.channel
						? `?tab=channel&channel=${encodeURIComponent(event.channel.toLowerCase())}`
						: undefined
				},
				{ text: formatDateTime(event.timestamp) }
			]
		}))
	);

	const sirLysergiumBerts = $derived.by(() => {
		const totals = globalData?.channel_totals;
		if (!totals) return null;
		const key = Object.keys(totals).find((name) => name.toLowerCase() === 'sir_lysergium');
		return key === undefined ? null : (totals[key] ?? 0);
	});
	const noGoldenzazaChance = $derived(
		sirLysergiumBerts === null
			? null
			: Math.pow(1 - GOLDENZAZA_CHECK_CHANCE, sirLysergiumBerts)
	);

	const channelEmoteMap = $derived(normalizeEmotes(channelEmotes));
	const channelBertItems = $derived(
		(channelData?.active_berts ?? []).map((bert) => ({
			bert,
			ids: emoteIdsForBert(bert, channelEmoteMap)
		}))
	);
	const channelBertsScrollable = $derived(
		!channelBertsExpanded && channelBertItems.length > PREVIEW_LIMIT
	);

	const channelTopUsers = $derived(
		channelData
			? sortCountMap(channelData.users, 10).map<TableRowData>((entry, index) => ({
					cells: [
						{ text: String(index + 1) },
						{
							text: entry.name,
							href: `?tab=user&user=${encodeURIComponent(entry.name)}`,
							linkVariant: 'strong'
						},
						{ text: formatNumber(entry.count) }
					]
				}))
			: []
	);

	const channelDaily = $derived(channelData ? buildDailySeries(channelData.daily_timeline) : []);
	const channelLast24 = $derived(channelData ? buildLast24Hours(channelData.hourly_timeline) : []);
	const channelCumulative = $derived(
		channelData ? buildTimelineSeries(channelData.hourly_timeline, channelData.total_activations) : []
	);
	const channelDiscoveries = $derived(
		channelData
			? discoveryRows(
					flattenFirstDiscover(channelData.first_person_per_bert, channelData.channel),
					false,
					() => channelEmoteMap
				)
			: []
	);
	const channelDiscoveriesScrollable = $derived(
		!channelDiscoveriesExpanded && channelDiscoveries.length > PREVIEW_LIMIT
	);

	const userChannelOptions = $derived.by<ComboboxOption[]>(() =>
		userData
			? Object.entries(userData.channels)
					.sort((a, b) => b[1].total - a[1].total)
					.map(([name, stats]) => ({
						value: name,
						label: name,
						detail: countDetail(stats.total)
					}))
			: []
	);

	const selectedUserChannel = $derived<UserChannelStats | null>(
		userData && userChannel ? (userData.channels[userChannel] ?? null) : null
	);
	const userEmoteMap = $derived(normalizeEmotes(userEmotes));
	const userMissingItems = $derived(
		(selectedUserChannel?.missing ?? []).map((bert) => ({
			bert,
			ids: emoteIdsForBert(bert, userEmoteMap)
		}))
	);

	type CollectedSortKey = 'bert' | 'count' | 'zazas' | 'zazaLs' | 'double' | 'firstSeen';
	const collectedSortKeys: readonly CollectedSortKey[] = [
		'bert',
		'count',
		'zazas',
		'zazaLs',
		'double',
		'firstSeen'
	];

	let collectedSortKey = $state<CollectedSortKey>('count');
	let collectedSortDir = $state<'asc' | 'desc'>('desc');
	const collectedSort = $derived({ key: collectedSortKey, direction: collectedSortDir });

	function resetCollectedScroll() {
		const scroller = collectedPreviewEl?.querySelector<HTMLElement>('.table-wrap');
		if (scroller) scroller.scrollTop = 0;
	}

	function sortCollectedBy(key: string) {
		if (!collectedSortKeys.includes(key as CollectedSortKey)) return;
		const next = key as CollectedSortKey;
		if (next === collectedSortKey) {
			collectedSortDir = collectedSortDir === 'asc' ? 'desc' : 'asc';
		} else {
			collectedSortKey = next;
			collectedSortDir = next === 'bert' || next === 'firstSeen' ? 'asc' : 'desc';
		}
		resetCollectedScroll();
	}

	function toggleMissingPreview() {
		missingExpanded = !missingExpanded;
		if (!missingExpanded && missingPreviewEl) missingPreviewEl.scrollTop = 0;
	}

	function toggleCollectedPreview() {
		collectedExpanded = !collectedExpanded;
		if (!collectedExpanded) resetCollectedScroll();
	}

	function toggleChannelBertsPreview() {
		channelBertsExpanded = !channelBertsExpanded;
		if (!channelBertsExpanded && channelBertsPreviewEl) channelBertsPreviewEl.scrollTop = 0;
	}

	function resetChannelDiscoveriesScroll() {
		const scroller = channelDiscoveriesPreviewEl?.querySelector<HTMLElement>('.table-wrap');
		if (scroller) scroller.scrollTop = 0;
	}

	function toggleChannelDiscoveriesPreview() {
		channelDiscoveriesExpanded = !channelDiscoveriesExpanded;
		if (!channelDiscoveriesExpanded) resetChannelDiscoveriesScroll();
	}

	function firstSeenTime(value: string): number {
		const time = Date.parse(value);
		return Number.isNaN(time) ? 0 : time;
	}

	const collectedRows = $derived.by<TableRowData[]>(() => {
		if (!selectedUserChannel) return [];
		const entries = Object.entries(selectedUserChannel.collected);
		const direction = collectedSortDir === 'asc' ? 1 : -1;
		entries.sort((a, b) => {
			const [nameA, infoA] = a;
			const [nameB, infoB] = b;
			let diff = 0;
			switch (collectedSortKey) {
				case 'bert':
					diff = nameA.localeCompare(nameB);
					break;
				case 'count':
					diff = infoA.count - infoB.count;
					break;
				case 'zazas':
					diff = infoA.zaza_count - infoB.zaza_count;
					break;
				case 'zazaLs':
					diff = infoA.zaza_l_count - infoB.zaza_l_count;
					break;
				case 'double':
					diff = infoA.double_zaza_count - infoB.double_zaza_count;
					break;
				case 'firstSeen':
					diff = firstSeenTime(infoA.first_seen) - firstSeenTime(infoB.first_seen);
					break;
			}
			if (diff !== 0) return diff * direction;
			return nameA.localeCompare(nameB);
		});
		return entries.map(([bert, info]) => {
			const emoteIds = emoteIdsForBert(bert, userEmoteMap);
			return {
				cells: [
					emoteIds.length > 0
						? { text: bert, emotes: emoteIds.map(emoteUrl) }
						: { text: bert },
					{ text: formatNumber(info.count) },
					{ text: formatNumber(info.zaza_count) },
					{ text: formatNumber(info.zaza_l_count) },
					{ text: formatNumber(info.double_zaza_count) },
					{ text: formatDate(info.first_seen) }
				]
			};
		});
	});

	const missingScrollable = $derived(
		!missingExpanded && userMissingItems.length > PREVIEW_LIMIT
	);
	const collectedScrollable = $derived(
		!collectedExpanded && collectedRows.length > PREVIEW_LIMIT
	);

	let previewContext = '';
	$effect(() => {
		const context = `${userData?.username ?? ''}|${userChannel}`;
		if (context === previewContext) return;
		previewContext = context;
		missingExpanded = false;
		collectedExpanded = false;
		if (missingPreviewEl) missingPreviewEl.scrollTop = 0;
		resetCollectedScroll();
	});

	let channelPreviewContext = '';
	$effect(() => {
		const context = channelData?.channel ?? '';
		if (context === channelPreviewContext) return;
		channelPreviewContext = context;
		channelBertsExpanded = false;
		channelDiscoveriesExpanded = false;
		if (channelBertsPreviewEl) channelBertsPreviewEl.scrollTop = 0;
		resetChannelDiscoveriesScroll();
	});

	const userDaily = $derived(selectedUserChannel ? buildDailySeries(selectedUserChannel.daily_timeline) : []);
	const userLast24 = $derived(selectedUserChannel ? buildLast24Hours(selectedUserChannel.hourly_timeline) : []);
	const userCumulative = $derived(
		selectedUserChannel
			? buildTimelineSeries(selectedUserChannel.hourly_timeline, selectedUserChannel.total)
			: []
	);
</script>

<div class="bertstats-page">
	<PageHeader
		title="Bert stats"
		description="Global, channel, and user bert totals, timelines, first discoveries, and a live activation feed."
	/>

	<Tabs
		label="Bert stats sections"
		tabs={tabs}
		bind:value={activeTab}
		idPrefix="bertstats"
		panelId="bertstats-panel"
	/>

	<div class="stats-layout">
	<TabPanel idPrefix="bertstats" value={activeTab}>
		{#if activeTab === 'global'}
			<section class="global-view" aria-label="Global bert stats">
				{#if globalLoading && !globalData}
					<Loading label="global stats" />
				{:else if globalError && !globalData}
					<ErrorMessage message={globalError}>
						<Button variant="secondary" onclick={() => loadGlobal()}>Try again</Button>
					</ErrorMessage>
				{:else if globalData}
					{#if globalError}
						<ErrorMessage message={globalError}>
							<Button variant="secondary" onclick={() => loadGlobal()}>Try again</Button>
						</ErrorMessage>
					{/if}
					<StatGrid>
						<Stat label="Total berts checked" value={formatNumber(globalData.total_activations)} />
						<Stat label="Channels" value={formatNumber(globalData.channel_count)} />
						<Stat
							label="Zazas"
							labelImages={[ZAZA_EMOTE_URL]}
							value={formatNumber(globalData.total_zazas)}
						/>
						<Stat
							label="ZazaLs"
							labelImages={[ZAZA_L_EMOTE_URL]}
							value={formatNumber(globalData.total_zaza_ls)}
						/>
						<Stat
							label="Double zazas"
							labelImages={[ZAZA_L_EMOTE_URL, ZAZA_EMOTE_URL]}
							value={formatNumber(globalData.total_double_zazas)}
						/>
					</StatGrid>

					<div class="two-col">
						<Section title="Top berters" description="Highest global totals.">
							{#if globalTopUsers.length === 0}
								<EmptyState message="No users recorded yet." />
							{:else}
								<DataTable
									label="Top berters"
									columns={[{ label: '#' }, { label: 'User' }, { label: 'Berts', numeric: true }]}
									rows={globalTopUsers}
								/>
							{/if}
						</Section>
						<Section title="Most popular berts" description="Most checked berts globally.">
							{#if globalTopBerts.length === 0}
								<EmptyState message="No berts recorded yet." />
							{:else}
								<DataTable
									label="Most popular berts"
									columns={[{ label: '#' }, { label: 'Bert' }, { label: 'Count', numeric: true }]}
									rows={globalTopBerts}
								/>
							{/if}
						</Section>
					</div>

					<Section title="Charts">
						<Chart
							title="Total berts globally, cumulative by hour"
							points={globalCumulative}
							valueLabel="berts"
						/>
					</Section>

					<Section title="First to discover" description="Earliest recorded discoverer for each bert, newest first. Top 15.">
						{#if globalDiscoveries.length === 0}
							<EmptyState message="No first discoveries recorded yet." />
						{:else}
							<DataTable
								label="Global first discoveries"
								columns={[
									{ label: 'Bert' },
									{ label: 'User' },
									{ label: 'Channel' },
									{ label: 'Discovered' }
								]}
								rows={globalDiscoveries}
							/>
						{/if}
					</Section>
				{/if}
			</section>
		{:else if activeTab === 'channel'}
			<section class="channel-view" aria-label="Channel lookup">
				<form
					class="lookup-form"
					onsubmit={(event) => {
						event.preventDefault();
						void loadChannel(channelQuery, true);
					}}
				>
					<Combobox
						label="Channel name"
						placeholder="channel name"
						bind:value={channelQuery}
						options={channelOptions}
						maxItems={20}
						emptyMessage="No matching channels."
						hideLabel
						onSelect={(value) => void loadChannel(value, true)}
					/>
					<Button type="submit" variant="primary">Look up</Button>
					<Button variant="quiet" onclick={clearChannel} disabled={!channelData && !channelQuery}>Clear</Button>
				</form>

				{#if channelLoading}
					<Loading label="channel stats" />
				{:else if channelError}
					<ErrorMessage message={channelError}>
						<Button variant="secondary" onclick={() => loadChannel(channelAttempt, true)}>Try again</Button>
					</ErrorMessage>
				{:else if !channelData}
					<EmptyState
						title="Channel lookup"
						message="Enter a channel name to see its bert totals, activity, and first discoveries."
					/>
				{:else}
					<div class="result-head">
						<h2>Stats for #{channelData.channel}</h2>
					</div>
					<StatGrid>
						<Stat label="Berts in this channel" value={formatNumber(channelData.total_activations)} />
						<Stat
							label="Zazas"
							labelImages={[ZAZA_EMOTE_URL]}
							value={formatNumber(channelData.total_zazas)}
						/>
						<Stat
							label="ZazaLs"
							labelImages={[ZAZA_L_EMOTE_URL]}
							value={formatNumber(channelData.total_zaza_ls)}
						/>
						<Stat
							label="Double zazas"
							labelImages={[ZAZA_L_EMOTE_URL, ZAZA_EMOTE_URL]}
							value={formatNumber(channelData.total_double_zazas)}
						/>
					</StatGrid>

					<div class="channel-split">
						<div class="channel-lists">
							<Section title="Top berters here">
								{#if channelTopUsers.length === 0}
									<EmptyState message="No users recorded in this channel." />
								{:else}
									<DataTable
										label="Top berters in this channel"
										columns={[{ label: '#' }, { label: 'User' }, { label: 'Berts', numeric: true }]}
										rows={channelTopUsers}
									/>
								{/if}
							</Section>
							<Section title="Channel bert list">
								{#if channelData.active_berts.length === 0}
									<EmptyState message="No active berts configured." />
								{:else}
									<div
										class={`preview-frame preview-chips ${channelBertsExpanded ? 'is-expanded' : channelBertsScrollable ? 'is-scrollable' : ''}`}
										id="channel-berts-preview"
										bind:this={channelBertsPreviewEl}
									>
										<ul class="emote-list">
											{#each channelBertItems as item (item.bert)}
												<li class="emote-item">
													{#if item.ids.length > 0}
														<HoverEmotes srcs={item.ids.map(emoteUrl)} label={item.bert} size="list" />
													{:else}
														<span class="emote-name">{item.bert}</span>
													{/if}
												</li>
											{/each}
										</ul>
									</div>
									{#if channelBertItems.length > PREVIEW_LIMIT}
										<div class="preview-controls">
											<Button
												size="sm"
												variant="secondary"
												aria-expanded={channelBertsExpanded}
												aria-controls="channel-berts-preview"
												onclick={toggleChannelBertsPreview}
											>
												{channelBertsExpanded
													? 'Collapse'
													: `Show all ${formatNumber(channelBertItems.length)}`}
											</Button>
										</div>
									{/if}
								{/if}
							</Section>
						</div>
						<div class="channel-charts">
							<Section title="Charts">
								<div class="chart-grid">
									<Chart title="Daily activity" points={channelDaily} valueLabel="berts" />
									<Chart title="Last 24 hours" points={channelLast24} type="bar" valueLabel="berts" />
								</div>
								<div class="chart-wide">
									<Chart
										title="Total berts in this channel, cumulative by hour"
										points={channelCumulative}
										valueLabel="berts"
									/>
								</div>
							</Section>
						</div>
					</div>

					<Section title="First to discover">
						{#if channelDiscoveries.length === 0}
							<EmptyState message="No first discoveries recorded for this channel." />
						{:else}
							<div
								class={`preview-frame preview-table ${channelDiscoveriesExpanded ? 'is-expanded' : channelDiscoveriesScrollable ? 'is-scrollable' : ''}`}
								id="channel-discoveries-preview"
								bind:this={channelDiscoveriesPreviewEl}
							>
								<DataTable
									label="Channel first discoveries"
									columns={[{ label: 'Bert' }, { label: 'User' }, { label: 'Discovered' }]}
									rows={channelDiscoveries}
									maxHeight={channelDiscoveriesScrollable
										? 'var(--size-preview-table-max)'
										: undefined}
									stickyHeader={channelDiscoveriesScrollable}
								/>
							</div>
							{#if channelDiscoveries.length > PREVIEW_LIMIT}
								<div class="preview-controls">
									<Button
										size="sm"
										variant="secondary"
										aria-expanded={channelDiscoveriesExpanded}
										aria-controls="channel-discoveries-preview"
										onclick={toggleChannelDiscoveriesPreview}
									>
										{channelDiscoveriesExpanded
											? 'Collapse'
											: `Show all ${formatNumber(channelDiscoveries.length)}`}
									</Button>
								</div>
							{/if}
						{/if}
					</Section>
				{/if}
			</section>
		{:else if activeTab === 'user'}
			<section class="user-view" aria-label="User lookup">
				<form
					class="lookup-form"
					onsubmit={(event) => {
						event.preventDefault();
						void loadUser(userQuery, true);
					}}
				>
					<Combobox
						label="Username"
						placeholder="username"
						bind:value={userQuery}
						options={userOptions}
						maxItems={20}
						emptyMessage="No matching users."
						hideLabel
						onSelect={(value) => void loadUser(value, true)}
					/>
					<Button type="submit" variant="primary">Look up</Button>
					<Button variant="quiet" onclick={clearUser} disabled={!userData && !userQuery}>Clear</Button>
				</form>

				{#if userLoading}
					<Loading label="user stats" />
				{:else if userError}
					<ErrorMessage message={userError}>
						<Button variant="secondary" onclick={() => loadUser(userAttempt, true)}>Try again</Button>
					</ErrorMessage>
				{:else if !userData}
					<EmptyState
						title="User lookup"
						message="Enter a username to see their global and per-channel bert progress."
					/>
				{:else}
					<StatGrid>
						<Stat label="Berts across all channels" value={formatNumber(userData.global_total)} />
						<Stat
							label="Zazas"
							labelImages={[ZAZA_EMOTE_URL]}
							value={formatNumber(userData.global_zazas)}
						/>
						<Stat
							label="ZazaLs"
							labelImages={[ZAZA_L_EMOTE_URL]}
							value={formatNumber(userData.global_zaza_ls)}
						/>
						<Stat
							label="Double zazas"
							labelImages={[ZAZA_L_EMOTE_URL, ZAZA_EMOTE_URL]}
							value={formatNumber(userData.global_double_zazas)}
						/>
					</StatGrid>

					{#if userChannelOptions.length > 0}
						<div class="channel-picker">
							<Combobox
								label="Channel"
								bind:value={userChannel}
								options={userChannelOptions}
								maxItems={20}
								filterable={false}
								emptyMessage="No channels available."
							/>
							{#if selectedUserChannel}
								<span class="channel-bert-count">
									{formatNumber(selectedUserChannel.total)} berts · {formatNumber(collectedRows.length)} collected · {formatNumber(userMissingItems.length)} missing
								</span>
							{/if}
						</div>
					{/if}

					{#if selectedUserChannel}
						<div class="user-split">
							<div class="user-lists">
							<Section title="Missing here">
								{#if userMissingItems.length === 0}
									<EmptyState message="All active berts are collected in this channel." />
								{:else}
									<div
										class={`preview-frame preview-chips ${missingExpanded ? 'is-expanded' : missingScrollable ? 'is-scrollable' : ''}`}
										id="missing-preview"
										bind:this={missingPreviewEl}
									>
										<ul class="emote-list">
											{#each userMissingItems as item (item.bert)}
												<li class="emote-item">
													{#if item.ids.length > 0}
														<HoverEmotes srcs={item.ids.map(emoteUrl)} label={item.bert} size="table" />
													{:else}
														<span class="emote-name">{item.bert}</span>
													{/if}
												</li>
											{/each}
										</ul>
									</div>
									{#if userMissingItems.length > PREVIEW_LIMIT}
										<div class="preview-controls">
											<Button
												size="sm"
												variant="secondary"
												aria-expanded={missingExpanded}
												aria-controls="missing-preview"
												onclick={toggleMissingPreview}
											>
												{missingExpanded
													? 'Collapse'
													: `Show all ${formatNumber(userMissingItems.length)}`}
											</Button>
										</div>
									{/if}
								{/if}
							</Section>
							<Section title="Collected here">
								{#if collectedRows.length === 0}
									<EmptyState message="No berts collected in this channel yet." />
								{:else}
									<div
										class={`preview-frame preview-table ${collectedExpanded ? 'is-expanded' : collectedScrollable ? 'is-scrollable' : ''}`}
										id="collected-preview"
										bind:this={collectedPreviewEl}
									>
										<DataTable
											label="Collected berts in this channel"
											columns={[
												{ label: 'Bert', sortKey: 'bert' },
												{ label: 'Count', numeric: true, sortKey: 'count' },
												{
													label: 'Zazas',
													labelImages: [ZAZA_EMOTE_URL],
													numeric: true,
													sortKey: 'zazas'
												},
												{
													label: 'ZazaLs',
													labelImages: [ZAZA_L_EMOTE_URL],
													numeric: true,
													sortKey: 'zazaLs'
												},
												{
													label: 'Double zazas',
													labelImages: [ZAZA_L_EMOTE_URL, ZAZA_EMOTE_URL],
													numeric: true,
													sortKey: 'double'
												},
												{ label: 'First seen', sortKey: 'firstSeen' }
											]}
											rows={collectedRows}
											sort={collectedSort}
											onSort={sortCollectedBy}
											maxHeight={collectedScrollable ? 'var(--size-preview-table-max)' : undefined}
											stickyHeader={collectedScrollable}
										/>
									</div>
									{#if collectedRows.length > PREVIEW_LIMIT}
										<div class="preview-controls">
											<Button
												size="sm"
												variant="secondary"
												aria-expanded={collectedExpanded}
												aria-controls="collected-preview"
												onclick={toggleCollectedPreview}
											>
												{collectedExpanded
													? 'Collapse'
													: `Show all ${formatNumber(collectedRows.length)}`}
											</Button>
										</div>
									{/if}
								{/if}
							</Section>
							</div>
							<div class="user-charts">
								<Section title="Charts">
									<div class="chart-grid">
										<Chart title="Total berts, daily" points={userDaily} valueLabel="berts" />
										<Chart title="Last 24 hours" points={userLast24} type="bar" valueLabel="berts" />
									</div>
									<div class="chart-wide">
										<Chart
											title="Total berts in this channel, cumulative by hour"
											points={userCumulative}
											valueLabel="berts"
										/>
									</div>
								</Section>
							</div>
						</div>
					{:else}
						<EmptyState message="No channel stats are available for this user." />
					{/if}
				{/if}
			</section>
		{:else if activeTab === 'goldenzaza'}
			<section aria-label="Goldenzaza hall of fame">
				{#if globalLoading && !globalData}
					<Loading label="Goldenzaza hall" />
				{:else if globalError && !globalData}
					<ErrorMessage message={globalError}>
						<Button variant="secondary" onclick={() => loadGlobal()}>Try again</Button>
					</ErrorMessage>
				{:else if globalData}
					<Section
						title="hall of fame"
						titleImage={GOLDENZAZA_EMOTE_URL}
						titleImageAlt="Goldenzaza"
					>
						{#if goldenzaRows.length === 0}
							<EmptyState>
								{#snippet message()}
									No
									<img
										class="inline-emote"
										src={GOLDENZAZA_EMOTE_URL}
										alt="Goldenzaza"
										loading="lazy"
									/>
									events have been recorded yet.
									{#if sirLysergiumBerts !== null && noGoldenzazaChance !== null}
										<span class="goldenzaza-odds">
											The chance of no
											<img
												class="inline-emote"
												src={GOLDENZAZA_EMOTE_URL}
												alt="Goldenzaza"
												loading="lazy"
											/>
											after {formatNumber(sirLysergiumBerts)} bertchecks in
											<Link href={`?tab=channel&channel=${encodeURIComponent('sir_lysergium')}`}>
												#sir_lysergium
											</Link>
											is {formatChance(noGoldenzazaChance)}.
										</span>
									{/if}
								{/snippet}
							</EmptyState>
						{:else}
							<DataTable
								label="Goldenzaza hall of fame"
								columns={[
									{ label: '#' },
									{ label: 'User' },
									{ label: 'Channel' },
									{ label: 'Time' }
								]}
								rows={goldenzaRows}
							/>
						{/if}
					</Section>
				{/if}
			</section>
		{/if}
	</TabPanel>

	<aside class="live-sidebar" aria-label="Live feed">
		<div class="live-head">
			<h2>Live feed</h2>
			<span class={`live-status ${feedStatus === 'error' ? 'is-error' : ''}`}>
				{feedStatus === 'open'
					? 'Connected'
					: feedStatus === 'connecting'
						? 'Connecting'
						: 'Reconnecting'}
			</span>
		</div>
		{#if feedItems.length === 0}
			<p class="live-empty">Waiting for bertchecks.</p>
		{:else}
			<ol class="live-list" aria-live="polite">
				{#each feedItems as item (item.id)}
					<li class="live-item">
						<div class="live-meta">
							<Link href={`?tab=channel&channel=${encodeURIComponent(item.channel)}`} strong>
								#{item.channel}
							</Link>
							<span class="live-time">{item.time}</span>
						</div>
						<div class="live-body">
							<Link href={`?tab=user&user=${encodeURIComponent(item.username)}`} strong>
								{item.username}
							</Link>
							{#if item.emotes.length === 0}
								<span class="live-bert">{item.bert}</span>
							{:else}
								<HoverEmotes srcs={item.emotes.map(emoteUrl)} label={item.bert} size="feed" />
							{/if}
							{#if item.isZaza}
								<span class="live-flag">zaza</span>
							{/if}
							{#if item.isZazaL}
								<span class="live-flag">zazaL</span>
							{/if}
						</div>
					</li>
				{/each}
			</ol>
		{/if}
	</aside>
	</div>
</div>

<style lang="scss">
	@use 'mixins' as m;

	.global-view :global(.stat-grid) {
		gap: var(--space-5) var(--space-2);

		@include m.respond(md) {
			grid-template-columns: repeat(5, minmax(0, 1fr));
		}
	}

	.stats-layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-8);

		@include m.respond(lg) {
			grid-template-columns: minmax(0, 1fr) var(--size-sidebar);
			align-items: start;
		}
	}

	.lookup-form {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
		margin-bottom: var(--space-5);
	}

	.result-head {
		margin-bottom: var(--space-4);

		h2 {
			font-size: var(--text-xl);
		}
	}

	.two-col {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0 var(--space-8);

		@include m.respond(md) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.user-split,
	.channel-split {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0 var(--space-6);

		@include m.respond(xl) {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-items: start;
		}
	}

	@include m.respond(xl) {
		.stats-layout:has(.user-split),
		.stats-layout:has(.channel-split) {
			--bertstats-content-width: calc(var(--width-content) - var(--space-6) * 2);
			--bertstats-wide-width: min(
				calc(100vw - var(--space-6) * 2),
				var(--size-bertstats-wide-max)
			);
			width: var(--bertstats-wide-width);
			margin-inline: calc((var(--bertstats-content-width) - var(--bertstats-wide-width)) / 2);
		}

		.stats-layout:has(.user-split) .user-view > :not(.user-split),
		.stats-layout:has(.user-split) .user-view > :global(.stat-grid),
		.stats-layout:has(.channel-split) .channel-view > :not(.channel-split),
		.stats-layout:has(.channel-split) .channel-view > :global(.stat-grid),
		.stats-layout:has(.channel-split) .channel-view > :global(.section) {
			max-width: var(--width-narrow);
			margin-left: calc((var(--bertstats-wide-width) - var(--bertstats-content-width)) / 2);
		}
	}

	.user-lists,
	.user-charts,
	.channel-lists,
	.channel-charts {
		min-width: 0;
	}

	.chart-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-6) 0;
	}

	.chart-wide {
		margin-top: var(--space-6);
	}

	.channel-picker {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-2);
		margin-top: var(--space-6);
	}

	.channel-bert-count {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.preview-frame {
		position: relative;
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		overflow: hidden;
	}

	.preview-frame.is-expanded {
		max-height: none;
		padding: 0;
		border: 0;
		border-radius: 0;
		overflow: visible;
		background: transparent;
	}

	.preview-chips {
		padding: var(--space-3) var(--space-4);
		background: var(--color-bg-subtle);

		&.is-scrollable {
			max-height: var(--size-preview-chips-max);
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}

	.preview-table {
		background: var(--color-bg);
	}

	.preview-table:not(.is-expanded) {
		:global(.data-table th:first-child),
		:global(.data-table td:first-child) {
			padding-left: var(--space-3);
		}

		:global(.data-table th:last-child),
		:global(.data-table td:last-child) {
			padding-right: var(--space-3);
		}
	}

	.preview-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: var(--space-2) var(--space-3);
		margin-top: var(--space-3);
	}

	.emote-list {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3) var(--space-5);
		margin: 0;
	}

	.emote-item {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		max-width: 100%;
		min-height: var(--size-emote-lg);
	}

	.emote-name {
		min-width: 0;
		overflow: hidden;
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.inline-emote {
		display: inline-block;
		width: auto;
		max-width: none;
		height: 1em;
		vertical-align: middle;
	}

	.goldenzaza-odds {
		display: block;
		margin-top: var(--space-3);
		padding-top: var(--space-3);
		border-top: var(--border-width) solid var(--color-border);
	}

	.live-sidebar {
		min-width: 0;
		border-top: var(--border-width) solid var(--color-border);
		padding-top: var(--space-4);

		@include m.respond(lg) {
			position: sticky;
			top: calc(var(--size-header-min-height) + var(--space-4));
			border: var(--border-width) solid var(--color-border);
			border-radius: var(--radius-sm);
			padding: var(--space-4);
			background: var(--color-bg-subtle);
		}
	}

	.live-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		padding-bottom: var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border);

		h2 {
			font-size: var(--text-lg);
		}
	}

	.live-status {
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);

		&.is-error {
			color: var(--color-warning);
		}
	}

	.live-empty {
		margin-top: var(--space-4);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.live-list {
		position: relative;
		max-height: var(--size-live-feed-max);
		margin: 0;
		overflow-y: auto;
		list-style: none;

		@include m.respond-below(lg) {
			max-height: var(--size-live-list-max);
		}
	}

	.live-item {
		min-width: 0;
		padding-block: var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border);

		&:last-child {
			border-bottom: 0;
		}
	}

	.live-meta {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
		min-width: 0;
		font-size: var(--text-xs);
	}

	.live-meta :global(.link) {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		font-family: var(--font-mono);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.live-time {
		flex: 0 0 auto;
		color: var(--color-text-faint);
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.live-body {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		min-width: 0;
		margin-top: var(--space-1);
		font-size: var(--text-sm);
	}

	.live-body :global(.link) {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.live-bert {
		flex: 0 1 auto;
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		color: var(--color-text);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.live-flag {
		color: var(--color-accent);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}
</style>
