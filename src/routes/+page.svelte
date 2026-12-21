<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import DataTable from '#lib/components/DataTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Section from '#lib/components/Section.svelte';
	import Stat from '#lib/components/Stat.svelte';
	import StatGrid from '#lib/components/StatGrid.svelte';
	import type { NameCount, SiteSummary } from '#lib/api/types';
	import { fetchSiteSummary } from '#lib/api/endpoints';
	import type { TableRowData } from '#lib/components/table';
	import { formatHours, formatNumber, formatTime, formatUptime, pluralize } from '#lib/utils/format';

	let summary = $state<SiteSummary | null>(null);
	let loading = $state(true);
	let error = $state('');
	let requestId = 0;

	async function load(initial = false) {
		const id = ++requestId;
		if (initial) loading = true;
		try {
			const data = await fetchSiteSummary();
			if (id !== requestId) return;
			summary = data;
			error = '';
		} catch (err) {
			if (id !== requestId) return;
			error = err instanceof Error ? err.message : 'Could not load the site summary.';
		} finally {
			if (id === requestId) {
				loading = false;
			}
		}
	}

	onMount(() => {
		void load(true);
		const timer = window.setInterval(() => void load(false), 30000);
		const onVisibility = () => {
			if (!document.hidden) void load(false);
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	const liveChannels = $derived((summary?.channels ?? []).filter((channel) => channel.live));

	const channelRows = $derived<TableRowData[]>(
		(summary?.channels ?? []).map((channel) => ({
			cells: [
				{
					text: channel.name,
					href: `/bertstats?tab=channel&channel=${encodeURIComponent(channel.name)}`,
					linkVariant: 'strong',
					dot: channel.live ? 'live' : 'offline'
				},
				{ text: formatNumber(channel.messages) },
				{ text: formatNumber(channel.commands) },
				{ text: formatNumber(channel.listeners) },
				{ text: formatNumber(channel.users) },
				{ text: formatNumber(channel.berts) },
				{ text: formatHours(channel.streamed_seconds) }
			]
		}))
	);

	function leaderRows(entries: NameCount[], prefix = ''): TableRowData[] {
		return entries.map((entry, index) => ({
			cells: [
				{ text: String(index + 1) },
				{ text: `${prefix}${entry.name}` },
				{ text: formatNumber(entry.count) }
			]
		}));
	}

	const topBertRows = $derived(leaderRows(summary?.top_berts ?? []));
	const topCommandRows = $derived(leaderRows(summary?.top_commands ?? [], (summary?.bot.prefix ?? '!').trim()));
	const topListenerRows = $derived(leaderRows(summary?.top_listeners ?? []));

	function thumbnailFor(thumbnail: string | undefined, channel: string): string {
		if (thumbnail) return thumbnail.replace('{width}', '640').replace('{height}', '360');
		return `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(channel)}-640x360.jpg`;
	}

	function hideImage(event: Event) {
		const image = event.currentTarget as HTMLImageElement | null;
		if (image) image.hidden = true;
	}
</script>

<PageHeader
	title="Overview"
	description="Live status of the channels pizza-son runs in, plus chat and bert totals."
>
	{#if summary}
		<span class="updated">Updated {formatTime(summary.generated_at)}</span>
	{/if}
</PageHeader>

{#if loading && !summary}
	<Loading label="site summary" />
{:else if error && !summary}
	<ErrorMessage message={error}>
		<Button variant="secondary" onclick={() => load(true)}>Try again</Button>
	</ErrorMessage>
{:else if summary}
	{#if error}
		<Notice tone="warning">
			<p>Refresh failed. Showing the last loaded summary. {error}</p>
		</Notice>
	{/if}

	<section class="overview-stats" aria-label="Totals">
		<StatGrid>
			<Stat label="Twitch channels" value={formatNumber(summary.bot.twitch_channels)} />
			<Stat label="Discord channels" value={formatNumber(summary.bot.discord_channels)} />
			<Stat label="Fluxer channels" value={formatNumber(summary.bot.fluxer_channels)} />
			<Stat label="Live now" value={formatNumber(summary.totals.live_channels)} />
			<Stat label="Hours streamed" value={formatHours(summary.totals.streamed_seconds)} />
			<Stat label="Messages" value={formatNumber(summary.totals.messages)} />
			<Stat label="Commands" value={formatNumber(summary.totals.commands)} />
			<Stat label="Listener hits" value={formatNumber(summary.totals.listener_activations)} />
			<Stat label="Chatters" value={formatNumber(summary.totals.unique_users)} />
			<Stat label="Berts checked" value={formatNumber(summary.totals.berts)} />
		</StatGrid>
	</section>

	<Section
		title="Live now"
		description={liveChannels.length > 0
			? `${liveChannels.length} ${pluralize(liveChannels.length, 'channel')} streaming`
			: undefined}
	>
		{#if liveChannels.length === 0}
			<EmptyState message="Nobody from the channel list is live right now." />
		{:else}
			<ul class="live-list">
				{#each liveChannels as channel (channel.name)}
					<li class="live-item">
						<a
							class="live-link"
							href={`https://twitch.tv/${encodeURIComponent(channel.name)}`}
							target="_blank"
							rel="noopener noreferrer"
						>
							<span class="live-thumb">
								<img
									src={thumbnailFor(channel.thumbnail, channel.name)}
									alt={`${channel.name} stream preview`}
									loading="lazy"
									onerror={hideImage}
								/>
							</span>
							<span class="live-body">
								<span class="live-line">
									<span class="live-channel">#{channel.name}</span>
									<span class="live-state">Live</span>
								</span>
								<span class="live-title">{channel.title || 'Untitled stream'}</span>
								<span class="live-meta">
									{channel.game || 'No category'}, {formatNumber(channel.viewers ?? 0)} viewers, {formatUptime(
										channel.uptime_seconds ?? 0
									)}
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</Section>

	<Section title="Channels" description="Activity recorded by pizza-son.">
		{#if summary.channels.length === 0}
			<EmptyState message="No channels recorded yet." />
		{:else}
			<DataTable
				label="Channel activity"
				columns={[
					{ label: 'Channel' },
					{ label: 'Messages', numeric: true },
					{ label: 'Commands', numeric: true },
					{ label: 'Listener hits', numeric: true },
					{ label: 'Chatters', numeric: true },
					{ label: 'Berts', numeric: true },
					{ label: 'Streamed', numeric: true }
				]}
				rows={channelRows}
			/>
		{/if}
	</Section>

	<div class="leader-grid">
		<Section title="Top berts">
			{#if topBertRows.length === 0}
				<EmptyState message="No berts recorded yet." />
			{:else}
				<DataTable
					label="Top berts"
					columns={[{ label: '#' }, { label: 'Bert' }, { label: 'Count', numeric: true }]}
					rows={topBertRows}
				/>
			{/if}
		</Section>
		<Section title="Top commands">
			{#if topCommandRows.length === 0}
				<EmptyState message="No commands recorded yet." />
			{:else}
				<DataTable
					label="Top commands"
					columns={[{ label: '#' }, { label: 'Command' }, { label: 'Count', numeric: true }]}
					rows={topCommandRows}
				/>
			{/if}
		</Section>
		<Section title="Top listeners">
			{#if topListenerRows.length === 0}
				<EmptyState message="No listener hits recorded yet." />
			{:else}
				<DataTable
					label="Top listeners"
					columns={[{ label: '#' }, { label: 'Listener' }, { label: 'Count', numeric: true }]}
					rows={topListenerRows}
				/>
			{/if}
		</Section>
	</div>
{/if}

<style lang="scss">
	@use 'mixins' as m;

	.updated {
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.overview-stats {
		margin-top: var(--space-8);
	}

	.live-list {
		display: grid;
		grid-template-columns: 1fr;
		gap: var(--space-6);
		margin: 0;

		@include m.respond(md) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		@include m.respond(lg) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	.live-item {
		min-width: 0;
		border-top: var(--border-width) solid var(--color-border);
		padding-top: var(--space-3);
	}

	.live-link {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		color: var(--color-text);
		text-decoration: none;

		&:hover .live-channel {
			color: var(--color-accent);
		}
	}

	.live-thumb {
		display: block;
		aspect-ratio: 16 / 9;
		overflow: hidden;
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);

		img {
			width: 100%;
			height: 100%;
			object-fit: cover;
		}
	}

	.live-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	.live-line {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-3);
	}

	.live-channel {
		min-width: 0;
		overflow: hidden;
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-weight: var(--weight-semibold);
		text-overflow: ellipsis;
		white-space: nowrap;
		transition: color var(--duration-fast) var(--ease-standard);
	}

	.live-state {
		flex: 0 0 auto;
		color: var(--color-accent);
		font-size: var(--text-xs);
		font-weight: var(--weight-semibold);
		text-transform: uppercase;
		letter-spacing: var(--tracking-normal);
	}

	.live-title {
		color: var(--color-text);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
		overflow-wrap: anywhere;
	}

	.live-meta {
		color: var(--color-text-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-snug);
		overflow-wrap: anywhere;
	}

	.leader-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0 var(--space-8);

		@include m.respond(lg) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
