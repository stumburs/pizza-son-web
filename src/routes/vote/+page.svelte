<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import DataTable from '#lib/components/DataTable.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Input from '#lib/components/Input.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Section from '#lib/components/Section.svelte';
	import Stat from '#lib/components/Stat.svelte';
	import StatGrid from '#lib/components/StatGrid.svelte';
	import type { TableRowData } from '#lib/components/table';
	import { fetchChannelStats, fetchEmotes, fetchVoteResults, submitVote } from '#lib/api/endpoints';
	import type { Emote, VoteResults } from '#lib/api/types';
	import { mockNotice, useMocks } from '#lib/config';
	import { emoteIdsForBert, emoteUrl, normalizeEmotes } from '#lib/utils/data';
	import { formatNumber } from '#lib/utils/format';

	const CHANNEL = 'sir_lysergium';
	const ROUND_SIZE = 5;
	const LS_BALLOTS = 'bertvote.ballots.v1';
	const LS_VOTER = 'bertvote.voter.v1';

	interface LocalBallot {
		voter: string;
		ranking: string[];
		ts: string;
	}

	interface StandingRow {
		name: string;
		points: number;
		rounds: number;
	}

	type StatusKind = '' | 'error' | 'warning' | 'success';

	// ---------------------------------------------------------------- data loading

	let allBerts = $state<string[]>([]);
	let emoteMap = $state<Record<string, string>>({});
	let current = $state<string[]>([]);
	let dataLoaded = $state(false);
	let loading = $state(true);
	let loadError = $state('');
	let loadToken = 0;

	let ballots = $state<LocalBallot[]>([]);
	let voter = $state('');
	let submitting = $state(false);
	let statusMessage = $state('');
	let statusKind = $state<StatusKind>('');

	let sharedResults = $state<VoteResults | null>(null);
	let sharedLoading = $state(true);
	let sharedError = $state('');
	let sharedToken = 0;

	let dragIndex = $state<number | null>(null);
	let dragOverIndex = $state<number | null>(null);

	// ---------------------------------------------------------------- local storage

	function isLocalBallot(value: unknown): value is LocalBallot {
		if (!value || typeof value !== 'object') return false;
		const ballot = value as Partial<LocalBallot>;
		return (
			typeof ballot.voter === 'string' &&
			ballot.voter.trim().length > 0 &&
			Array.isArray(ballot.ranking) &&
			ballot.ranking.length >= 2 &&
			ballot.ranking.every(
				(name): name is string => typeof name === 'string' && name.trim().length > 0
			)
		);
	}

	function loadLocal() {
		try {
			const rawBallots = localStorage.getItem(LS_BALLOTS);
			if (rawBallots) {
				const parsed: unknown = JSON.parse(rawBallots);
				if (Array.isArray(parsed)) {
					ballots = parsed.filter(isLocalBallot).map((ballot) => ({
						voter: ballot.voter,
						ranking: ballot.ranking,
						ts: typeof ballot.ts === 'string' ? ballot.ts : ''
					}));
				}
			}
		} catch {
			ballots = [];
		}
		try {
			voter = localStorage.getItem(LS_VOTER) ?? '';
		} catch {
			voter = '';
		}
	}

	function saveBallots() {
		try {
			localStorage.setItem(LS_BALLOTS, JSON.stringify(ballots));
		} catch {
			// Local storage can be unavailable; the round still counts for this session.
		}
	}

	function saveVoter(value: string) {
		try {
			localStorage.setItem(LS_VOTER, value);
		} catch {
			// Remembering the display name is optional.
		}
	}

	// ---------------------------------------------------------------- network

	async function loadBallotData() {
		const token = ++loadToken;
		loading = true;
		loadError = '';
		try {
			const [channelStats, emotes] = await Promise.all([
				fetchChannelStats(CHANNEL),
				fetchEmotes(CHANNEL).catch(() => [] as Emote[])
			]);
			if (token !== loadToken) return;
			const names = [...new Set((channelStats.active_berts ?? []).map((name) => String(name)))];
			allBerts = names;
			emoteMap = normalizeEmotes(emotes);
			if (names.length >= 2) {
				current = sampleRound();
				dataLoaded = true;
			} else {
				current = [];
				dataLoaded = false;
			}
		} catch (err) {
			if (token !== loadToken) return;
			allBerts = [];
			current = [];
			dataLoaded = false;
			loadError = err instanceof Error ? err.message : 'Could not load the vote round.';
		} finally {
			if (token === loadToken) loading = false;
		}
	}

	async function refreshShared() {
		const token = ++sharedToken;
		sharedLoading = true;
		try {
			const results = await fetchVoteResults();
			if (token !== sharedToken) return;
			sharedResults = results;
			sharedError = '';
		} catch (err) {
			if (token !== sharedToken) return;
			sharedError = err instanceof Error ? err.message : 'Could not load the shared tally.';
		} finally {
			if (token === sharedToken) sharedLoading = false;
		}
	}

	onMount(() => {
		loadLocal();
		void loadBallotData();
		void refreshShared();
	});

	// ---------------------------------------------------------------- round and ranking

	function shuffled<T>(items: T[]): T[] {
		const copy = items.slice();
		for (let index = copy.length - 1; index > 0; index -= 1) {
			const swapIndex = Math.floor(Math.random() * (index + 1));
			const a = copy[index];
			const b = copy[swapIndex];
			if (a === undefined || b === undefined) continue;
			copy[index] = b;
			copy[swapIndex] = a;
		}
		return copy;
	}

	function sameSet(a: string[], b: string[]): boolean {
		if (a.length !== b.length) return false;
		const left = a.slice().sort().join('\n');
		const right = b.slice().sort().join('\n');
		return left === right;
	}

	function sampleRound(): string[] {
		if (allBerts.length < 2) return [];
		const pool = shuffled(allBerts);
		const take = Math.min(ROUND_SIZE, pool.length);
		let pick = pool.slice(0, take);
		if (pool.length > take && current.length === take && sameSet(pick, current)) {
			const alternative = pool[take];
			if (alternative !== undefined) {
				pick = pick.slice();
				pick[0] = alternative;
			}
		}
		return pick;
	}

	function nextRound() {
		current = sampleRound();
		clearDrag();
	}

	function ordinal(value: number): string {
		if (value === 1) return '1st';
		if (value === 2) return '2nd';
		if (value === 3) return '3rd';
		return `${value}th`;
	}

	function positionLabel(index: number, total: number): string {
		const points = total - 1 - index;
		return `${ordinal(index + 1)}, ${points} ${points === 1 ? 'pt' : 'pts'}`;
	}

	function move(index: number, direction: -1 | 1) {
		const target = index + direction;
		if (index < 0 || target < 0 || index >= current.length || target >= current.length) return;
		const next = current.slice();
		const from = next[index];
		const to = next[target];
		if (from === undefined || to === undefined) return;
		next[index] = to;
		next[target] = from;
		current = next;
	}

	function clearDrag() {
		dragIndex = null;
		dragOverIndex = null;
	}

	function onDragStart(event: DragEvent, index: number) {
		dragIndex = index;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', String(index));
		}
	}

	function onDrop(index: number) {
		const from = dragIndex;
		clearDrag();
		if (from === null || from === index) return;
		if (from < 0 || from >= current.length || index < 0 || index >= current.length) return;
		const next = current.slice();
		const item = next.splice(from, 1)[0];
		if (item === undefined) return;
		next.splice(index, 0, item);
		current = next;
	}

	function bordaTotals(list: LocalBallot[]): StandingRow[] {
		const totals: Record<string, number> = {};
		const rounds: Record<string, number> = {};
		for (const ballot of list) {
			const size = ballot.ranking.length;
			ballot.ranking.forEach((name, position) => {
				totals[name] = (totals[name] ?? 0) + (size - 1 - position);
				rounds[name] = (rounds[name] ?? 0) + 1;
			});
		}
		return Object.keys(totals)
			.map((name) => ({ name, points: totals[name] ?? 0, rounds: rounds[name] ?? 0 }))
			.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
	}

	async function submitCurrent() {
		if (submitting || !dataLoaded) return;
		const name = voter.trim();
		if (!name) {
			statusMessage = 'Enter a display name before submitting.';
			statusKind = 'error';
			return;
		}
		if (current.length < 2) {
			statusMessage = 'The round needs at least two berts.';
			statusKind = 'error';
			return;
		}

		const ranking = current.slice();
		const ballot: LocalBallot = { voter: name, ranking, ts: new Date().toISOString() };
		ballots = [...ballots, ballot];
		saveBallots();
		saveVoter(name);
		nextRound();

		submitting = true;
		statusMessage = 'Submitting vote...';
		statusKind = '';
		try {
			await submitVote({ voter: name, ranking });
			statusMessage = 'Vote saved locally and sent to the shared tally. New berts are ready.';
			statusKind = 'success';
			await refreshShared();
		} catch {
			statusMessage =
				'Vote saved locally. The shared tally could not be reached; your vote is still stored in this browser.';
			statusKind = 'warning';
		} finally {
			submitting = false;
		}
	}

	function resetLocal() {
		if (ballots.length === 0) return;
		const message = `Delete all ${ballots.length} locally saved ${ballots.length === 1 ? 'round' : 'rounds'} in this browser?`;
		if (!window.confirm(message)) return;
		ballots = [];
		saveBallots();
		statusMessage = 'Local votes cleared.';
		statusKind = '';
	}

	// ---------------------------------------------------------------- derived view data

	const rankItems = $derived(
		current.map((name, index) => ({
			name,
			index,
			label: positionLabel(index, current.length),
			images: emoteIdsForBert(name, emoteMap).map(emoteUrl)
		}))
	);

	const localRows = $derived.by<TableRowData[]>(() => {
		const standings = bordaTotals(ballots);
		return standings.slice(0, 30).map((row, index) => ({
			cells: [
				{ text: String(index + 1) },
				{
					text: row.name,
					images: emoteIdsForBert(row.name, emoteMap).map(emoteUrl)
				},
				{ text: formatNumber(row.points) },
				{ text: formatNumber(row.rounds) }
			]
		}));
	});

	const localUniqueBerts = $derived(bordaTotals(ballots).length);
	const localRoundCount = $derived(ballots.length);

	const sharedRows = $derived.by<TableRowData[]>(() => {
		if (!sharedResults) return [];
		const totals = sharedResults.totals ?? {};
		const appearances = sharedResults.appearances ?? {};
		return Object.keys(totals)
			.map((name) => ({
				name,
				points: Number(totals[name]) || 0,
				rounds: Number(appearances[name]) || 0
			}))
			.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
			.slice(0, 30)
			.map<TableRowData>((row, index) => ({
				cells: [
					{ text: String(index + 1) },
					{
						text: row.name,
						images: emoteIdsForBert(row.name, emoteMap).map(emoteUrl)
					},
					{ text: formatNumber(row.points) },
					{ text: formatNumber(row.rounds) }
				]
			}));
	});

	const canSubmit = $derived(
		dataLoaded && !submitting && current.length >= 2 && voter.trim().length > 0
	);
</script>

<PageHeader
	title="Bert vote"
	description="Rank five random berts from channel sir_lysergium each round. First place gets 4 points, then 3, 2, 1, and last place gets 0."
/>

{#if useMocks}
	<Notice tone="info">
		<p>{mockNotice}</p>
	</Notice>
{/if}

{#if loading && !dataLoaded}
	<Loading label="berts and emotes" />
{:else if loadError}
	<ErrorMessage message={loadError}>
		<Button variant="secondary" onclick={() => loadBallotData()}>Try again</Button>
	</ErrorMessage>
{:else if allBerts.length < 2}
	<EmptyState
		title="Voting is unavailable"
		message="Channel sir_lysergium needs at least two active berts before a round can be shown."
	>
		<Button variant="secondary" onclick={() => loadBallotData()}>Try again</Button>
	</EmptyState>
{:else}
	<Section
		title="Your ballot"
		description="Top is best and bottom is worst. Reorder with the move buttons or by dragging a row."
	>
		<form
			class="ballot"
			onsubmit={(event) => {
				event.preventDefault();
				void submitCurrent();
			}}
		>
			<div class="ballot-head">
				<Input
					label="Display name (required)"
					placeholder="pizza_tm"
					value={voter}
					onValueChange={(value) => {
						voter = value;
						saveVoter(value.trim());
					}}
					autocomplete="off"
					maxlength={40}
					required
					width="search"
				/>
			</div>

			{#if rankItems.length === 0}
				<EmptyState message="No berts are available for this round.">
					<Button variant="secondary" onclick={nextRound}>Start a round</Button>
				</EmptyState>
			{:else}
				<ol class="rank-list">
					{#each rankItems as item (item.name)}
						<li
							class={`rank-item ${dragIndex === item.index ? 'is-dragging' : ''} ${dragOverIndex === item.index && dragIndex !== null && dragIndex !== item.index ? 'is-dragover' : ''}`}
							draggable="true"
							ondragstart={(event) => onDragStart(event, item.index)}
							ondragover={(event) => {
								event.preventDefault();
								if (dragIndex !== null && dragIndex !== item.index) dragOverIndex = item.index;
							}}
							ondragleave={() => {
								if (dragOverIndex === item.index) dragOverIndex = null;
							}}
							ondrop={(event) => {
								event.preventDefault();
								onDrop(item.index);
							}}
							ondragend={clearDrag}
						>
							<span class="rank-pos">{item.label}</span>
							<span class="rank-bert">
								<span class="rank-emotes">
									{#each item.images as src (src)}
										<img class="rank-emote" src={src} alt="" loading="lazy" />
									{/each}
								</span>
								<span class="rank-name">{item.name}</span>
							</span>
							<span class="rank-controls">
								<Button
									variant="secondary"
									size="sm"
									onclick={() => move(item.index, -1)}
									disabled={item.index === 0 || submitting}
									aria-label={`Move ${item.name} up`}
								>
									<span class="rank-arrow" aria-hidden="true">↑</span>
								</Button>
								<Button
									variant="secondary"
									size="sm"
									onclick={() => move(item.index, 1)}
									disabled={item.index === rankItems.length - 1 || submitting}
									aria-label={`Move ${item.name} down`}
								>
									<span class="rank-arrow" aria-hidden="true">↓</span>
								</Button>
							</span>
						</li>
					{/each}
				</ol>
			{/if}

			<div class="ballot-actions">
				<Button type="submit" variant="primary" disabled={!canSubmit}>
					{submitting ? 'Submitting...' : 'Submit ranking and continue'}
				</Button>
				<span class="status-block">
					{#if statusMessage}
						<span class={`status ${statusKind ? `is-${statusKind}` : ''}`} role="status" aria-live="polite">
							{statusMessage}
						</span>
					{:else if !voter.trim()}
						<span class="status">A display name is required to submit.</span>
					{/if}
				</span>
			</div>
			<p class="hint">
				Each round is saved in this browser and sent to the shared tally. The shared tally is updated
				after a successful submit.
			</p>
		</form>
	</Section>

	<div class="standings-grid">
		<Section title="Your standings (Borda)" description="Top 30 berts from rounds saved in this browser.">
			<StatGrid>
				<Stat label="Rounds saved here" value={formatNumber(localRoundCount)} />
				<Stat label="Berts ranked" value={formatNumber(localUniqueBerts)} />
			</StatGrid>
			{#if localRows.length === 0}
				<EmptyState message="No votes saved in this browser yet." />
			{:else}
				<div class="table-block">
					<DataTable
						label="Your standings"
						columns={[
							{ label: '#' },
							{ label: 'Bert' },
							{ label: 'Points', numeric: true },
							{ label: 'Rounds', numeric: true }
						]}
						rows={localRows}
					/>
				</div>
			{/if}
			<div class="section-actions">
				<Button variant="secondary" size="sm" onclick={resetLocal} disabled={ballots.length === 0}>
					Reset my votes
				</Button>
			</div>
		</Section>

		<Section title="Shared standings (all voters)" description="Top 30 berts across submitted ballots.">
			{#snippet actions()}
				<Button variant="secondary" size="sm" onclick={() => refreshShared()} disabled={sharedLoading}>
					{sharedLoading ? 'Refreshing...' : 'Refresh'}
				</Button>
			{/snippet}
			<StatGrid>
				<Stat
					label="Rounds counted on server"
					value={sharedResults ? formatNumber(sharedResults.total_ballots) : '-'}
				/>
			</StatGrid>
			{#if sharedLoading && !sharedResults}
				<Loading label="shared tally" />
			{:else if sharedError && !sharedResults}
				<ErrorMessage message={sharedError}>
					<Button variant="secondary" size="sm" onclick={() => refreshShared()}>Try again</Button>
				</ErrorMessage>
			{:else if sharedRows.length === 0}
				<EmptyState message="No shared votes have been submitted yet." />
			{:else}
				{#if sharedError}
					<Notice tone="warning">
						<p>Refresh failed. Showing the last loaded shared tally. {sharedError}</p>
					</Notice>
				{/if}
				<div class="table-block">
					<DataTable
						label="Shared standings"
						columns={[
							{ label: '#' },
							{ label: 'Bert' },
							{ label: 'Points', numeric: true },
							{ label: 'Rounds', numeric: true }
						]}
						rows={sharedRows}
					/>
				</div>
			{/if}
		</Section>
	</div>

	<Section title="How scoring works">
		<p class="prose">
			Each round ranks five berts. The top bert gets 4 points, then 3, 2, 1, and the bottom bert gets
			0. Points add up across every round and every voter. A bert that appears in more rounds can score
			more overall.
		</p>
	</Section>
{/if}

<style lang="scss">
	@use 'mixins' as m;

	.ballot {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
	}

	.ballot-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
	}

	.rank-list {
		display: flex;
		flex-direction: column;
		margin: 0;
		border-top: var(--border-width) solid var(--color-border);
		list-style: none;
	}

	.rank-item {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		grid-template-areas:
			'pos controls'
			'bert controls';
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding-block: var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border);
		background: transparent;
		transition: background-color var(--duration-fast) var(--ease-standard);

		@include m.respond(md) {
			grid-template-columns: var(--size-rank-pos-width) minmax(0, 1fr) auto;
			grid-template-areas: 'pos bert controls';
		}

		&.is-dragging {
			opacity: 0.55;
		}

		&.is-dragover {
			background: var(--color-bg-subtle);
			outline: var(--border-width) dashed var(--color-border-strong);
			outline-offset: calc(var(--border-width) * -1);
		}
	}

	.rank-pos {
		grid-area: pos;
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.rank-bert {
		grid-area: bert;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
	}

	.rank-emotes {
		display: inline-flex;
		flex: 0 0 var(--size-rank-emote-slot);
		flex-direction: column;
		align-items: center;
		justify-content: center;
		width: var(--size-rank-emote-slot);
	}

	.rank-emote {
		display: block;
		width: 100%;
		height: var(--size-emote-rank);
		object-fit: contain;
	}

	.rank-name {
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.rank-controls {
		grid-area: controls;
		display: inline-flex;
		gap: var(--space-1);
	}

	.rank-arrow {
		display: block;
		font-size: var(--text-xl);
		font-weight: var(--weight-semibold);
		line-height: 1;
	}

	.ballot-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}

	.status-block {
		min-width: 0;
		flex: 1 1 var(--size-field-basis);
	}

	.status {
		display: inline-block;
		color: var(--color-text-muted);
		font-size: var(--text-sm);

		&.is-error {
			color: var(--color-danger);
		}

		&.is-warning {
			color: var(--color-warning);
		}

		&.is-success {
			color: var(--color-success);
		}
	}

	.hint {
		margin: 0;
		max-width: var(--width-prose);
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}

	.standings-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0 var(--space-8);

		@include m.respond(lg) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.table-block {
		margin-top: var(--space-4);
	}

	.section-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-4);
	}

	.prose {
		max-width: var(--width-prose);
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}
</style>
