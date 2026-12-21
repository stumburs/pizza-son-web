<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Select from '#lib/components/Select.svelte';
	import { fetchChannelStats, fetchEmotes, fetchGlobalStats } from '#lib/api/endpoints';
	import type { Emote } from '#lib/api/types';
	import { emoteIdsForBert, emoteUrl, normalizeEmotes } from '#lib/utils/data';
	import { formatDateKey, formatDateKeyLabel } from '#lib/utils/format';

	const MAX_GUESSES = 6;
	const MIN_WORD_LENGTH = 4;
	const MAX_WORD_LENGTH = 10;
	const STORAGE_PREFIX = 'bertle:';
	const ENDLESS_PREFIX = 'bertle:endless:';
	const MODE_KEY = 'bertle:mode';
	const STREAK_PREFIX = 'bertle:endless:streak:';
	const CHANNEL_KEY = 'bertle:channel';

	type Mode = 'daily' | 'endless';
	type Mark = 'correct' | 'present' | 'absent';

	interface GameState {
		date: string;
		target: string;
		guesses: string[];
		gaveUp: boolean;
	}

	interface SavedState {
		date?: string;
		target?: string;
		guesses?: unknown;
		gaveUp?: boolean;
	}

	interface KeyDef {
		key: string;
		label: string;
		wide?: boolean;
	}

	const keyboardRows: KeyDef[][] = [
		'qwertyuiop'.split('').map((key) => ({ key, label: key })),
		'asdfghjkl'.split('').map((key) => ({ key, label: key })),
		[
			{ key: 'enter', label: 'Enter', wide: true },
			...'zxcvbnm'.split('').map((key) => ({ key, label: key })),
			{ key: 'backspace', label: 'Del', wide: true }
		]
	];

	// Bootstrap and channel game
	let channels = $state<string[]>([]);
	let channelsLoading = $state(true);
	let channelsError = $state('');
	let noChannels = $state(false);
	let selectedChannel = $state('');

	// Game game
	let mode = $state<Mode>('daily');
	let channel = $state('');
	let candidates = $state<string[]>([]);
	let emoteMap = $state<Record<string, string>>({});
	let game = $state<GameState | null>(null);
	let typed = $state('');
	let channelLoading = $state(false);
	let channelError = $state('');
	let emptyMessage = $state('');
	let streakValue = $state(0);
	let loadToken = 0;
	let message = $state('');
	let messageKind = $state<'error' | 'success' | ''>('');
	let messageTimer: ReturnType<typeof setTimeout> | null = null;

	const channelOptions = $derived(channels.map((name) => ({ value: name, label: `#${name}` })));
	const controlsDisabled = $derived(channelsLoading || channelLoading || candidates.length === 0);

	// ---------------------------------------------------------------- storage and game rules

	function cleanGuesses(guesses: unknown, target: string): string[] {
		if (!Array.isArray(guesses)) return [];
		return guesses
			.filter(
				(guess): guess is string =>
					typeof guess === 'string' &&
					guess.length === target.length &&
					/^[a-z]+$/.test(guess)
			)
			.slice(0, MAX_GUESSES);
	}

	function loadDailyState(channelName: string, words: string[]): GameState {
		const today = formatDateKey();
		try {
			const raw = localStorage.getItem(STORAGE_PREFIX + channelName);
			if (raw) {
				const saved = JSON.parse(raw) as SavedState;
				if (
					saved &&
					saved.date === today &&
					typeof saved.target === 'string' &&
					/^[a-z]+$/.test(saved.target) &&
					Array.isArray(saved.guesses)
				) {
					return {
						date: saved.date,
						target: saved.target,
						guesses: cleanGuesses(saved.guesses, saved.target),
						gaveUp: Boolean(saved.gaveUp)
					};
				}
			}
		} catch {
			// Storage can be unavailable; fall through to a fresh daily word.
		}

		const target = words[hashSeed(`${channelName}:${today}`) % words.length] ?? words[0] ?? '';
		return { date: today, target, guesses: [], gaveUp: false };
	}

	function hashSeed(text: string): number {
		let hash = 2166136261;
		for (let index = 0; index < text.length; index += 1) {
			hash ^= text.charCodeAt(index);
			hash = Math.imul(hash, 16777619);
		}
		return hash >>> 0;
	}

	function randomTarget(words: string[], avoid: string): string {
		const pool = words.filter((word) => word !== avoid);
		const options = pool.length > 0 ? pool : words;
		return options[Math.floor(Math.random() * options.length)] ?? words[0] ?? '';
	}

	function newEndlessState(words: string[], avoid: string): GameState {
		return {
			date: formatDateKey(),
			target: randomTarget(words, avoid),
			guesses: [],
			gaveUp: false
		};
	}

	function loadEndlessState(channelName: string, words: string[]): GameState {
		try {
			const raw = localStorage.getItem(ENDLESS_PREFIX + channelName);
			if (raw) {
				const saved = JSON.parse(raw) as SavedState;
				if (
					saved &&
					typeof saved.target === 'string' &&
					/^[a-z]+$/.test(saved.target) &&
					Array.isArray(saved.guesses)
				) {
					return {
						date: saved.date || formatDateKey(),
						target: saved.target,
						guesses: cleanGuesses(saved.guesses, saved.target),
						gaveUp: Boolean(saved.gaveUp)
					};
				}
			}
		} catch {
			// Storage can be unavailable; fall through to a fresh endless word.
		}

		return newEndlessState(words, '');
	}

	function storageKey(): string {
		return (mode === 'endless' ? ENDLESS_PREFIX : STORAGE_PREFIX) + channel;
	}

	function saveState() {
		if (!game || !channel) return;
		try {
			localStorage.setItem(storageKey(), JSON.stringify(game));
		} catch {
			// The game still works without persistence.
		}
	}

	function readStreak(channelName: string): number {
		if (!channelName) return 0;
		try {
			return Number(localStorage.getItem(STREAK_PREFIX + channelName)) || 0;
		} catch {
			return 0;
		}
	}

	function setStreak(value: number) {
		if (!channel) return;
		const next = Math.max(0, value);
		streakValue = next;
		try {
			localStorage.setItem(STREAK_PREFIX + channel, String(next));
		} catch {
			// Streak tracking is optional.
		}
	}

	function updateEndlessStreak(won: boolean) {
		if (mode !== 'endless') return;
		setStreak(won ? streakValue + 1 : 0);
	}

	function hasWon(value: GameState | null): boolean {
		if (!value || value.guesses.length === 0) return false;
		return value.guesses[value.guesses.length - 1] === value.target;
	}

	function isGameOver(value: GameState | null): boolean {
		if (!value) return true;
		return value.gaveUp || hasWon(value) || value.guesses.length >= MAX_GUESSES;
	}

	function scoreGuess(guess: string, target: string): Mark[] {
		const marks: Mark[] = new Array<Mark>(target.length).fill('absent');
		const remaining: Record<string, number> = {};

		for (let index = 0; index < target.length; index += 1) {
			if (guess[index] === target[index]) {
				marks[index] = 'correct';
			} else {
				const letter = target[index] ?? '';
				remaining[letter] = (remaining[letter] ?? 0) + 1;
			}
		}

		for (let index = 0; index < target.length; index += 1) {
			if (marks[index] === 'correct') continue;
			const letter = guess[index] ?? '';
			if ((remaining[letter] ?? 0) > 0) {
				marks[index] = 'present';
				remaining[letter] = (remaining[letter] ?? 0) - 1;
			}
		}

		return marks;
	}

	function keyStates(): Record<string, Mark> {
		const rank: Record<Mark, number> = { absent: 1, present: 2, correct: 3 };
		const states: Record<string, Mark> = {};
		if (!game) return states;
		for (const guess of game.guesses) {
			const marks = scoreGuess(guess, game.target);
			for (let index = 0; index < guess.length; index += 1) {
				const letter = guess[index] ?? '';
				const mark = marks[index] ?? 'absent';
				const previous = states[letter];
				if (!previous || rank[mark] > rank[previous]) states[letter] = mark;
			}
		}
		return states;
	}

	// ---------------------------------------------------------------- navigation and fetching

	function setMessage(text: string, kind: 'error' | 'success' | '' = '') {
		if (messageTimer) clearTimeout(messageTimer);
		message = text;
		messageKind = kind;
		if (text) {
			messageTimer = setTimeout(() => {
				message = '';
				messageKind = '';
				messageTimer = null;
			}, 2600);
		}
	}

	async function loadChannels() {
		channelsLoading = true;
		channelsError = '';
		noChannels = false;
		try {
			const data = await fetchGlobalStats();
			const counts = new Map<string, number>();
			for (const [rawName, rawCount] of Object.entries(data.channel_totals ?? {})) {
				const name = String(rawName).toLowerCase();
				if (!name || /^\d{17,20}$/.test(name)) continue;
				counts.set(name, (counts.get(name) ?? 0) + (Number(rawCount) || 0));
			}
			const names = [...counts.keys()].sort(
				(a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0)
			);
			channels = names;
			if (names.length === 0) {
				noChannels = true;
				selectedChannel = '';
				return;
			}

			let remembered = '';
			try {
				remembered = localStorage.getItem(CHANNEL_KEY) ?? '';
			} catch {
				remembered = '';
			}
			const initial = names.includes(remembered) ? remembered : (names[0] ?? '');
			selectedChannel = initial;
			if (initial) await loadChannel(initial);
		} catch (err) {
			channels = [];
			selectedChannel = '';
			channelsError = err instanceof Error ? err.message : 'Could not load channels.';
		} finally {
			channelsLoading = false;
		}
	}

	async function loadChannel(name: string) {
		const token = ++loadToken;
		channel = name;
		channelLoading = true;
		channelError = '';
		emptyMessage = '';
		candidates = [];
		emoteMap = {};
		game = null;
		typed = '';
		setMessage('');

		try {
			localStorage.setItem(CHANNEL_KEY, name);
		} catch {
			// Remembering the last channel is optional.
		}

		try {
			const [stats, emotes] = await Promise.all([
				fetchChannelStats(name),
				fetchEmotes(name).catch(() => [] as Emote[])
			]);
			if (token !== loadToken) return;
			emoteMap = normalizeEmotes(emotes);
			candidates = [
				...new Set(
					(stats.active_berts ?? [])
						.map((bert) => String(bert).toLowerCase())
						.filter(
							(bert) =>
								/^[a-z]+$/.test(bert) &&
								bert.length >= MIN_WORD_LENGTH &&
								bert.length <= MAX_WORD_LENGTH
						)
				)
			].sort();

			if (candidates.length === 0) {
				emptyMessage = `#${name} has no bert names with ${MIN_WORD_LENGTH} to ${MAX_WORD_LENGTH} letters (a to z). Try another channel.`;
				return;
			}

			game = mode === 'daily' ? loadDailyState(name, candidates) : loadEndlessState(name, candidates);
			streakValue = readStreak(name);
		} catch (err) {
			if (token !== loadToken) return;
			channelError = err instanceof Error ? err.message : `Could not load berts for #${name}.`;
			candidates = [];
			game = null;
		} finally {
			if (token === loadToken) channelLoading = false;
		}
	}

	function handleChannelChange(name: string) {
		if (!name || name === channel) return;
		void loadChannel(name);
	}

	function switchMode(nextMode: Mode) {
		if (mode === nextMode || controlsDisabled || !channel || candidates.length === 0) return;
		mode = nextMode;
		try {
			localStorage.setItem(MODE_KEY, mode);
		} catch {
			// Mode persistence is optional.
		}
		typed = '';
		setMessage('');
		game = mode === 'daily' ? loadDailyState(channel, candidates) : loadEndlessState(channel, candidates);
		streakValue = readStreak(channel);
	}

	// ---------------------------------------------------------------- game actions

	function submitGuess() {
		if (!game || isGameOver(game)) return;
		if (typed.length !== game.target.length) {
			setMessage(`Guess must be ${game.target.length} letters.`, 'error');
			return;
		}
		game.guesses.push(typed);
		typed = '';
		const wonNow = hasWon(game);
		if (mode === 'endless' && (wonNow || game.guesses.length >= MAX_GUESSES)) {
			updateEndlessStreak(wonNow);
		}
		saveState();
		if (wonNow) setMessage('Solved.', 'success');
		else if (game.guesses.length >= MAX_GUESSES) setMessage('Out of guesses.', 'error');
	}

	function handleKey(key: string) {
		if (!game || isGameOver(game)) return;
		if (key === 'enter') {
			submitGuess();
			return;
		}
		if (key === 'backspace') {
			typed = typed.slice(0, -1);
			return;
		}
		if (/^[a-z]$/.test(key) && typed.length < game.target.length) {
			typed += key;
			if (message && messageKind === 'error') setMessage('');
		}
	}

	function giveUp() {
		if (!game || isGameOver(game)) return;
		game.gaveUp = true;
		typed = '';
		updateEndlessStreak(false);
		saveState();
		setMessage('The bert has been revealed.');
	}

	function nextBert() {
		if (mode !== 'endless' || !game || !isGameOver(game) || candidates.length === 0) return;
		game = newEndlessState(candidates, game.target);
		typed = '';
		saveState();
		setMessage('New bert.');
	}

	function shareText(): string {
		if (!game) return '';
		const score = hasWon(game) ? `${game.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
		const label =
			mode === 'endless'
				? `Bertle endless, #${channel}, streak ${streakValue}`
				: `Bertle ${game.date}, #${channel}`;
		const lines = [`${label}, ${score}`];
		for (const guess of game.guesses) {
			lines.push(
				scoreGuess(guess, game.target)
					.map((mark) => (mark === 'correct' ? '=' : mark === 'present' ? '+' : '.'))
					.join('')
			);
		}
		return lines.join('\n');
	}

	async function copyText(text: string): Promise<boolean> {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			const area = document.createElement('textarea');
			area.value = text;
			area.setAttribute('readonly', '');
			area.style.position = 'fixed';
			area.style.opacity = '0';
			document.body.appendChild(area);
			area.select();
			let copied = false;
			try {
				copied = document.execCommand('copy');
			} catch {
				copied = false;
			}
			area.remove();
			return copied;
		}
	}

	async function shareResult() {
		if (!game || !isGameOver(game)) return;
		const copied = await copyText(shareText());
		setMessage(
			copied ? 'Result copied to clipboard.' : 'Could not copy the result.',
			copied ? 'success' : 'error'
		);
	}

	function handleWindowKeydown(event: KeyboardEvent) {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const target = event.target;
		if (target instanceof Element) {
			if (target.closest('input, select, textarea, [contenteditable="true"]')) return;
			if (event.key === 'Enter' && target.closest('button, a')) return;
		}

		if (event.key === 'Enter') {
			event.preventDefault();
			handleKey('enter');
		} else if (event.key === 'Backspace') {
			event.preventDefault();
			handleKey('backspace');
		} else if (/^[a-zA-Z]$/.test(event.key)) {
			event.preventDefault();
			handleKey(event.key.toLowerCase());
		}
	}

	onMount(() => {
		try {
			if (localStorage.getItem(MODE_KEY) === 'endless') mode = 'endless';
		} catch {
			mode = 'daily';
		}
		void loadChannels();
		window.addEventListener('keydown', handleWindowKeydown);
		return () => {
			window.removeEventListener('keydown', handleWindowKeydown);
			if (messageTimer) clearTimeout(messageTimer);
		};
	});

	// ---------------------------------------------------------------- derived view data

	const won = $derived(hasWon(game));
	const over = $derived(isGameOver(game));
	const keyStateMap = $derived(game ? keyStates() : {});
	const targetLength = $derived(game?.target.length ?? MIN_WORD_LENGTH);

	const statusText = $derived.by(() => {
		if (channelsLoading) return 'Loading channels.';
		if (channelLoading) return `Loading berts for #${channel}.`;
		if (!game) return '';
		const streakPart = mode === 'endless' ? `, streak ${streakValue}` : '';
		const prefix = mode === 'endless' ? 'Endless' : formatDateKeyLabel(game.date);
		if (hasWon(game)) {
			return `Solved in ${game.guesses.length}/${MAX_GUESSES}${streakPart}`;
		}
		if (game.gaveUp) {
			return `Gave up after ${game.guesses.length}/${MAX_GUESSES}${streakPart}`;
		}
		if (game.guesses.length >= MAX_GUESSES) {
			return `Out of guesses${streakPart}`;
		}
		return `${prefix}, ${game.target.length} letters, ${game.guesses.length}/${MAX_GUESSES} guesses${streakPart}`;
	});

	const resultEmotes = $derived(
		game ? emoteIdsForBert(game.target, emoteMap).map((id) => ({ id, url: emoteUrl(id) })) : []
	);
	const resultSingle = $derived(resultEmotes.length === 1 && game?.target !== 'bigbert');

	interface BoardTile {
		letter: string;
		mark: Mark | null;
	}

	interface BoardRow {
		tiles: BoardTile[];
	}

	const boardRows = $derived.by<BoardRow[]>(() => {
		const rows: BoardRow[] = [];
		const guesses = game?.guesses ?? [];
		const target = game?.target ?? '';
		const activeRow = game && !over ? guesses.length : -1;
		for (let rowIndex = 0; rowIndex < MAX_GUESSES; rowIndex += 1) {
			const guess = guesses[rowIndex];
			const marks = guess && target ? scoreGuess(guess, target) : null;
			const tiles: BoardTile[] = [];
			for (let colIndex = 0; colIndex < targetLength; colIndex += 1) {
				const letter = guess
					? (guess[colIndex] ?? '')
					: rowIndex === activeRow
						? (typed[colIndex] ?? '')
						: '';
				const mark = marks ? (marks[colIndex] ?? 'absent') : null;
				tiles.push({ letter, mark });
			}
			rows.push({ tiles });
		}
		return rows;
	});

	const keyboardView = $derived(
		keyboardRows.map((row) => row.map((key) => ({ ...key, state: keyStateMap[key.key] })))
	);
</script>

<PageHeader
	title="Bertle"
	description="Guess the name of a bert from the selected channel. Daily gives one bert per channel per day. Endless keeps going and tracks your streak."
/>

<ul class="legend" aria-label="Tile markers">
	<li><span class="legend-mark mark-correct">=</span> Right letter, right spot</li>
	<li><span class="legend-mark mark-present">+</span> Right letter, wrong spot</li>
	<li><span class="legend-mark mark-absent">.</span> Letter not in the bert</li>
</ul>

<section class="game" aria-label="Bertle game">
	<div class="controls">
		{#if channels.length > 0}
			<Select
				label="Channel"
				options={channelOptions}
				bind:value={selectedChannel}
				onValueChange={handleChannelChange}
				disabled={channelsLoading || channelLoading}
				width="search"
			/>
		{/if}
		<div class="mode-group" role="group" aria-label="Game mode">
			<Button
				variant={mode === 'daily' ? 'primary' : 'secondary'}
				aria-pressed={mode === 'daily'}
				disabled={controlsDisabled}
				onclick={() => switchMode('daily')}
			>
				Daily
			</Button>
			<Button
				variant={mode === 'endless' ? 'primary' : 'secondary'}
				aria-pressed={mode === 'endless'}
				disabled={controlsDisabled}
				onclick={() => switchMode('endless')}
			>
				Endless
			</Button>
		</div>
	</div>

	<p class="game-status" role="status" aria-live="polite">{statusText}</p>
	<p class="game-message {messageKind ? `is-${messageKind}` : ''}" role="status" aria-live="polite">
		{message}
	</p>

	{#if channelsLoading && channels.length === 0}
		<Loading label="channels" />
	{:else if channelsError}
		<ErrorMessage message={channelsError}>
			<Button variant="secondary" onclick={() => loadChannels()}>Try again</Button>
		</ErrorMessage>
	{:else if noChannels}
		<EmptyState message="No channels with berts have been recorded yet." />
	{:else if channelLoading}
		<Loading label={`berts for #${channel}`} />
	{:else if channelError}
		<ErrorMessage message={channelError}>
			<Button variant="secondary" onclick={() => loadChannel(selectedChannel || channel)}>Try again</Button>
		</ErrorMessage>
	{:else if emptyMessage}
		<EmptyState message={emptyMessage} />
	{:else if game}
		<div class="board-wrap" style="--cols: {targetLength}">
			<div class="board" aria-label="Guess board">
				{#each boardRows as row, rowIndex (rowIndex)}
					<div class="board-row">
						{#each row.tiles as tile, colIndex (colIndex)}
							<div
								class="tile {tile.letter ? 'is-filled' : ''} {tile.mark ? `mark-${tile.mark}` : ''}"
								title={tile.mark
									? `${tile.letter}: ${tile.mark === 'correct' ? 'right letter, right spot' : tile.mark === 'present' ? 'right letter, wrong spot' : 'not in the bert'}`
									: undefined}
							>
								{tile.letter}
							</div>
						{/each}
					</div>
				{/each}
			</div>
		</div>

		{#if over}
			<div class="result" role="status">
				<div class="result-emote">
					{#if resultEmotes.length > 0}
						<span class={`result-emotes ${resultSingle ? '' : 'composite'}`}>
							{#each resultEmotes as emote (emote.id)}
								<img src={emote.url} alt={resultSingle ? game.target : ''} class="result-image" />
							{/each}
						</span>
					{:else}
						<span class="result-letter" aria-hidden="true">{game.target[0]?.toUpperCase() ?? '?'}</span>
					{/if}
				</div>
				<div class="result-body">
					<h2 class="result-title">
						{won ? `Solved in ${game.guesses.length}/${MAX_GUESSES}` : 'The bert was'}
					</h2>
					<p class="result-name">
						<strong>{game.target}</strong>
						<span class="result-channel">
							#{channel}{#if mode === 'endless'}, streak {streakValue}{/if}
						</span>
					</p>
				</div>
			</div>
		{/if}

		<div class="actions">
			<Button variant="secondary" onclick={giveUp} disabled={over}>Give up</Button>
			{#if mode === 'endless' && over}
				<Button variant="primary" onclick={nextBert}>Next bert</Button>
			{/if}
			<Button variant="secondary" onclick={shareResult} disabled={!over}>Copy result</Button>
		</div>

		<div class="keyboard" aria-label="On-screen keyboard">
			{#each keyboardView as row, rowIndex (rowIndex)}
				<div class="key-row">
					{#each row as key (key.key)}
						<button
							type="button"
							class="key {key.wide ? 'key-wide' : ''} {key.state ? `mark-${key.state}` : ''}"
							disabled={over}
							aria-label={key.key === 'backspace' ? 'Backspace' : undefined}
							onclick={() => handleKey(key.key)}
						>
							{key.label}
						</button>
					{/each}
				</div>
			{/each}
		</div>

		{#if over}
			<details class="share-details">
				<summary>Share preview</summary>
				<pre class="share-text">{shareText()}</pre>
				<p class="share-hint">Markers: = right spot, + wrong spot, . not in the bert.</p>
			</details>
		{/if}
	{/if}
</section>

<style lang="scss">
	@use 'mixins' as m;

	.legend {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2) var(--space-5);
		margin: var(--space-3) 0 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.legend li {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.legend-mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--size-legend-mark);
		height: var(--size-legend-mark);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		font-family: var(--font-sans);
		font-weight: var(--weight-semibold);
	}

	.mark-correct {
		background: var(--color-accent);
		border-color: var(--color-accent);
		color: var(--color-on-accent);
	}

	.mark-present {
		background: var(--color-surface-hover);
		border-color: var(--color-accent);
		color: var(--color-text);
	}

	.mark-absent {
		background: var(--color-bg-subtle);
		border-color: var(--color-border);
		color: var(--color-text-muted);
	}

	.game {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin-top: var(--space-4);
		padding-top: var(--space-4);
		border-top: var(--border-width) solid var(--color-border);
	}

	.game > :global(.empty-state),
	.game > :global(.error-message) {
		width: 100%;
		max-width: var(--size-board-max);
	}

	.controls {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
	}

	.mode-group {
		display: flex;
		gap: var(--space-2);
	}

	.game-status {
		min-height: var(--size-game-status-min);
		margin-top: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--text-md);
		text-align: center;
	}

	.game-message {
		min-height: var(--size-game-status-min);
		color: var(--color-text-muted);
		font-size: var(--text-md);
		text-align: center;

		&:empty {
			min-height: 0;
		}

		&.is-error {
			color: var(--color-danger);
		}

		&.is-success {
			color: var(--color-success);
		}
	}

	.board-wrap {
		--game-tile: var(--size-game-tile-max);
		width: min(
			100%,
			calc(var(--cols, 5) * (var(--game-tile) + var(--space-1)) - var(--space-1)),
			var(--size-board-max)
		);
		max-width: var(--size-board-max);
		margin-top: var(--space-2);

		@include m.respond(md) {
			--game-tile: clamp(
				var(--size-game-tile-min),
				calc((100vh - var(--size-game-chrome-height)) / 6),
				var(--size-game-tile-max)
			);
		}
	}

	.board {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
	}

	.board-row {
		display: grid;
		grid-template-columns: repeat(var(--cols, 5), minmax(0, 1fr));
		gap: var(--space-1);
	}

	.tile {
		display: flex;
		align-items: center;
		justify-content: center;
		aspect-ratio: 1;
		min-width: 0;
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-xl);
		font-weight: var(--weight-semibold);
		text-transform: uppercase;
		user-select: none;

		@include m.respond(md) {
			font-size: var(--text-2xl);
		}

		&.is-filled {
			border-color: var(--color-border-strong);
			background: var(--color-surface);
		}

		&.mark-correct {
			border-color: var(--color-accent);
			background: var(--color-accent);
			color: var(--color-on-accent);
		}

		&.mark-present {
			border-color: var(--color-accent);
			background: var(--color-surface-hover);
			color: var(--color-text);
		}

		&.mark-absent {
			border-color: var(--color-border);
			background: var(--color-bg-subtle);
			color: var(--color-text-faint);
		}
	}

	.result {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-5);
		width: 100%;
		max-width: var(--size-board-max);
		margin-top: var(--space-6);
		padding-block: var(--space-4);
		border-top: var(--border-width) solid var(--color-border);
		border-bottom: var(--border-width) solid var(--color-border);
	}

	.result-emote {
		flex: 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: var(--size-emote-lg);
		min-height: var(--size-emote-lg);
	}

	.result-emotes {
		display: inline-flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
	}

	.result-image {
		width: auto;
		max-width: none;
		height: var(--size-emote-lg);
	}

	.result-letter {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--size-emote-lg);
		height: var(--size-emote-lg);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-xl);
		font-weight: var(--weight-semibold);
	}

	.result-body {
		min-width: 0;
	}

	.result-title {
		margin: 0;
		font-size: var(--text-lg);
	}

	.result-name {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin: var(--space-1) 0 0;
		font-family: var(--font-sans);
	}

	.result-channel {
		color: var(--color-text-muted);
		font-size: var(--text-xs);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}

	.keyboard {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		width: 100%;
		max-width: var(--size-keyboard-max);
		margin-top: var(--space-4);
	}

	.key-row {
		display: flex;
		gap: var(--space-1);
	}

	.key {
		flex: 1 1 0;
		min-width: 0;
		min-height: var(--size-key-min);
		padding: 0 var(--space-1);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-md);
		font-weight: var(--weight-medium);
		text-transform: uppercase;
		transition:
			background-color var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);

		&:hover:not(:disabled) {
			background: var(--color-surface-hover);
		}

		&:disabled {
			cursor: default;
		}

		&.mark-correct {
			border-color: var(--color-accent);
			background: var(--color-accent);
			color: var(--color-on-accent);
		}

		&.mark-present {
			border-color: var(--color-accent);
			background: var(--color-surface-hover);
			color: var(--color-text);
		}

		&.mark-absent {
			border-color: var(--color-border);
			background: var(--color-bg-subtle);
			color: var(--color-text-faint);
		}
	}

	.key-wide {
		flex: 1.6 1 0;
		font-size: var(--text-sm);
		text-transform: none;
	}

	.share-details {
		width: 100%;
		max-width: var(--size-board-max);
		margin-top: var(--space-5);
		color: var(--color-text-muted);
		font-size: var(--text-sm);

		summary {
			cursor: pointer;
			color: var(--color-text);
		}
	}

	.share-text {
		margin: var(--space-3) 0 var(--space-2);
		padding: var(--space-3);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
	}

	.share-hint {
		margin: 0;
		font-size: var(--text-xs);
	}
</style>
