<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Input from '#lib/components/Input.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import TabPanel from '#lib/components/TabPanel.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import type { TabItem } from '#lib/components/tabs';
	import { fetchQuotes } from '#lib/api/endpoints';
	import type { QuoteChannel, QuotesResponse } from '#lib/api/types';
	import { sanitizeQuoteHtml } from '#lib/utils/html';
	import { formatDate, formatNumber, formatTime } from '#lib/utils/format';

	const REFRESH_MS = 60000;

	let data = $state<QuotesResponse | null>(null);
	let active = $state('');
	let query = $state('');
	let loading = $state(true);
	let refreshing = $state(false);
	let error = $state('');
	let requestId = 0;

	function initialChannel(): string {
		if (typeof window === 'undefined') return '';
		return (new URLSearchParams(window.location.search).get('channel') ?? '').trim().toLowerCase();
	}

	async function load(initial = false) {
		const id = ++requestId;
		if (initial) loading = true;
		else refreshing = true;
		try {
			const result = await fetchQuotes();
			if (id !== requestId) return;
			const channels = Array.isArray(result.channels) ? result.channels : [];
			const next: QuotesResponse = { ...result, channels };
			data = next;
			error = '';
			if (!channels.some((channel) => channel.name === active)) {
				active = channels[0]?.name ?? '';
			}
		} catch (err) {
			if (id !== requestId) return;
			error = err instanceof Error ? err.message : 'Could not load quotes.';
		} finally {
			if (id === requestId) {
				loading = false;
				refreshing = false;
			}
		}
	}

	onMount(() => {
		active = initialChannel();
		void load(true);
		const timer = window.setInterval(() => {
			if (!document.hidden) void load(false);
		}, REFRESH_MS);
		const onVisibility = () => {
			if (!document.hidden) void load(false);
		};
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});

	const tabs = $derived<TabItem[]>(
		(data?.channels ?? []).map((channel) => ({
			id: channel.name,
			label: `${channel.name} (${formatNumber(channel.count)})`
		}))
	);

	const selectedChannel = $derived<QuoteChannel | null>(
		data?.channels.find((channel) => channel.name === active) ?? null
	);

	const visibleQuotes = $derived.by(() => {
		if (!selectedChannel) return [];
		const needle = query.trim().toLowerCase();
		if (!needle) return selectedChannel.quotes;
		return selectedChannel.quotes.filter(
			(quote) =>
				quote.text.toLowerCase().includes(needle) ||
				(quote.added_by || '').toLowerCase().includes(needle)
		);
	});

	const emptyMessage = $derived.by(() => {
		if (!selectedChannel) return 'No quotes have been saved yet.';
		if (query.trim()) return 'No quotes match that search.';
		return 'No quotes in this channel yet.';
	});

	const statusText = $derived.by(() => {
		if (loading && !data) return 'Loading quotes.';
		if (error) return 'Refresh failed.';
		if (!data) return '';
		const stamp = formatTime(data.generated_at);
		return stamp === '-' ? 'Updated' : `Updated ${stamp}`;
	});
</script>

<PageHeader
	title="Quotes"
	description="Things people said in chat, saved with the quote command."
>
	{#if data}
		<span class="quote-total">{formatNumber(data.total)} total</span>
	{/if}
</PageHeader>

<div class="controls">
	<Input
		label="Search quotes"
		type="search"
		placeholder="Search quotes or names"
		bind:value={query}
		hideLabel
		width="search"
		autocomplete="off"
	/>
	<Button variant="secondary" onclick={() => load(false)} disabled={loading || refreshing}>
		{refreshing ? 'Refreshing...' : 'Refresh'}
	</Button>
	<span class={`status ${error ? 'is-error' : ''}`} role="status" aria-live="polite">{statusText}</span>
</div>

{#if error && data}
	<Notice tone="warning">
		<p>Refresh failed. Showing the last loaded quotes. {error}</p>
	</Notice>
{/if}

{#if loading && !data}
	<Loading label="quotes" />
{:else if error && !data}
	<ErrorMessage message={error}>
		<Button variant="secondary" onclick={() => load(true)}>Try again</Button>
	</ErrorMessage>
{:else if data}
	{#if tabs.length > 0}
		<Tabs
			tabs={tabs}
			bind:value={active}
			label="Quote channels"
			idPrefix="quotes"
			panelId="quotes-panel"
			wrap
		/>
	{/if}
	<TabPanel idPrefix="quotes" value={active || 'none'}>
		{#if visibleQuotes.length === 0}
			<EmptyState message={emptyMessage} />
		{:else}
			<ol class="quote-list" aria-live="polite">
				{#each visibleQuotes as quote (quote.number)}
					<li>
						<article class="quote">
							<span class="quote-index" aria-label={`Quote ${quote.number}`}>{quote.number}</span>
							<div class="quote-main">
								<p class="quote-text">{@html sanitizeQuoteHtml(quote.html)}</p>
								<p class="quote-meta">
									<span>by {quote.added_by || 'unknown'}</span>
									{#if quote.created_at}
										<span>{formatDate(quote.created_at)}</span>
									{/if}
								</p>
							</div>
						</article>
					</li>
				{/each}
			</ol>
		{/if}
	</TabPanel>
	<p class="refresh-note">Refreshes automatically while this tab is open.</p>
{/if}

<style lang="scss">
	@use 'mixins' as m;

	.quote-total {
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
		margin-top: var(--space-6);
	}

	.status {
		padding-bottom: var(--space-2);
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;

		&.is-error {
			color: var(--color-danger);
		}
	}

	.quote-list {
		margin: 0;
	}

	.quote-list li {
		border-bottom: var(--border-width) solid var(--color-border);

		&:last-child {
			border-bottom: 0;
		}
	}

	.quote {
		display: grid;
		grid-template-columns: var(--size-quote-index-width) minmax(0, 1fr);
		gap: var(--space-4);
		padding-block: var(--space-4);
	}

	.quote-index {
		color: var(--color-text-faint);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		line-height: var(--leading-normal);
		text-align: right;
	}

	.quote-main {
		min-width: 0;
	}

	.quote-text {
		max-width: var(--size-quote-body-width);
		color: var(--color-text);
		font-size: var(--text-md);
		line-height: var(--leading-normal);
		overflow-wrap: anywhere;

		:global(.emote) {
			display: inline-block;
			width: auto;
			max-width: none;
			height: var(--size-emote-md);
			margin-inline: var(--size-emote-gap);
			vertical-align: middle;
		}
	}

	.quote-meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin-top: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--text-xs);
		overflow-wrap: anywhere;
	}

	.refresh-note {
		margin-top: var(--space-6);
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}
</style>
