<script lang="ts">
	import { onMount } from 'svelte';
	import Button from '#lib/components/Button.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Input from '#lib/components/Input.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Select from '#lib/components/Select.svelte';
	import TabPanel from '#lib/components/TabPanel.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import type { TabItem } from '#lib/components/tabs';
	import { fetchDocs } from '#lib/api/endpoints';
	import type { CommandCategory, CommandDoc, DocsResponse, ListenerDoc } from '#lib/api/types';
	import { formatNumber } from '#lib/utils/format';

	let data = $state<DocsResponse | null>(null);
	let loading = $state(true);
	let error = $state('');

	let activeTab = $state('commands');
	let commandQuery = $state('');
	let category = $state('all');
	let listenerQuery = $state('');

	async function load() {
		loading = true;
		error = '';
		try {
			data = await fetchDocs();
		} catch (err) {
			data = null;
			error = err instanceof Error ? err.message : 'Could not load docs.';
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void load();
	});

	const tabs = $derived<TabItem[]>(
		data
			? [
					{ id: 'commands', label: `Commands (${formatNumber(data.total_commands)})` },
					{ id: 'listeners', label: `Listeners (${formatNumber(data.total_listeners)})` }
				]
			: []
	);

	const categoryOptions = $derived([
		{ value: 'all', label: 'All categories' },
		...(data?.commands ?? []).map((group) => ({ value: group.name, label: group.name }))
	]);

	function commandMatches(command: CommandDoc, query: string): boolean {
		if (!query) return true;
		const parts = [
			command.name,
			command.description,
			command.usage,
			command.permission,
			command.cooldown ?? '',
			...(command.examples ?? []).flatMap((example) => [example.input, example.output])
		];
		return parts.join(' ').toLowerCase().includes(query);
	}

	const filteredGroups = $derived.by<CommandCategory[]>(() => {
		if (!data) return [];
		const query = commandQuery.trim().toLowerCase();
		return data.commands
			.filter((group) => category === 'all' || group.name === category)
			.map((group) => ({
				...group,
				commands: group.commands.filter((command) => commandMatches(command, query))
			}))
			.filter((group) => group.commands.length > 0);
	});

	const visibleCommandCount = $derived(
		filteredGroups.reduce((total, group) => total + group.commands.length, 0)
	);
	const commandsFiltering = $derived(commandQuery.trim().length > 0 || category !== 'all');

	const commandStatus = $derived.by(() => {
		if (!data) return '';
		const total = formatNumber(data.total_commands);
		if (commandsFiltering) {
			return `${formatNumber(visibleCommandCount)} of ${total} commands`;
		}
		return `${total} commands`;
	});

	const filteredListeners = $derived.by<ListenerDoc[]>(() => {
		if (!data) return [];
		const query = listenerQuery.trim().toLowerCase();
		if (!query) return data.listeners;
		return data.listeners.filter((listener) =>
			[listener.name, listener.description, listener.permission]
				.join(' ')
				.toLowerCase()
				.includes(query)
		);
	});

	const listenerStatus = $derived.by(() => {
		if (!data) return '';
		const total = formatNumber(data.total_listeners);
		if (listenerQuery.trim()) {
			return `${formatNumber(filteredListeners.length)} of ${total} listeners`;
		}
		return `${total} listeners`;
	});

	function exampleCount(count: number): string {
		return `${formatNumber(count)} ${count === 1 ? 'example' : 'examples'}`;
	}
</script>

<PageHeader
	title="Docs"
	description="All the commands and passive listeners pizza-son supports."
/>

{#if loading && !data}
	<Loading label="docs" />
{:else if error && !data}
	<ErrorMessage message={error}>
		<Button variant="secondary" onclick={() => load()}>Try again</Button>
	</ErrorMessage>
{:else if data}
	<Tabs label="Documentation sections" tabs={tabs} bind:value={activeTab} idPrefix="docs" panelId="docs-panel" />

	<TabPanel idPrefix="docs" value={activeTab}>
		{#if activeTab === 'commands'}
			<div class="controls">
				<Input
					label="Search commands"
					type="search"
					placeholder="Search commands"
					bind:value={commandQuery}
					hideLabel
					width="search"
					autocomplete="off"
				/>
				<Select label="Command category" options={categoryOptions} bind:value={category} hideLabel width="search" />
			</div>
			<p class="status" role="status" aria-live="polite">{commandStatus}</p>

			{#if filteredGroups.length === 0}
				<EmptyState message={data.commands.length === 0 ? 'No commands are documented yet.' : 'No commands match those filters.'} />
			{:else}
				<div class="groups">
					{#each filteredGroups as group (group.name)}
						<section class="group" aria-label={`${group.name} commands`}>
							<div class="group-head">
								<h2>{group.name}</h2>
								<span class="group-count">{formatNumber(group.commands.length)}</span>
							</div>
							{#each group.commands as command (command.name)}
								<article class="entry">
									<div class="entry-head">
										<h3><code>{data.prefix}{command.name}</code></h3>
										<span class="entry-perm">{command.permission}</span>
									</div>
									{#if command.description}
										<p class="entry-desc">{command.description}</p>
									{/if}
									{#if command.usage}
										<p class="entry-usage"><code>{command.usage}</code></p>
									{/if}
									{#if command.cooldown}
										<p class="entry-meta">Cooldown {command.cooldown}</p>
									{/if}
									{#if (command.examples ?? []).length > 0}
										<details class="examples">
											<summary>{exampleCount((command.examples ?? []).length)}</summary>
											<ul class="example-list">
												{#each command.examples ?? [] as example, index (index)}
													<li class="example">
														<code>{example.input}</code>
														{#if example.output}
															<span class="example-sep" aria-hidden="true">-&gt;</span>
															<code>{example.output}</code>
														{/if}
													</li>
												{/each}
											</ul>
										</details>
									{/if}
								</article>
							{/each}
						</section>
					{/each}
				</div>
			{/if}
		{:else}
			<div class="controls">
				<Input
					label="Search listeners"
					type="search"
					placeholder="Search listeners"
					bind:value={listenerQuery}
					hideLabel
					width="search"
					autocomplete="off"
				/>
			</div>
			<p class="status" role="status" aria-live="polite">{listenerStatus}</p>

			{#if filteredListeners.length === 0}
				<EmptyState message={data.listeners.length === 0 ? 'No listeners are documented yet.' : 'No listeners match that search.'} />
			{:else}
				<div class="listener-list">
					{#each filteredListeners as listener (listener.name)}
						<article class="entry entry-listener">
							<div class="entry-head">
								<h3><code>{listener.name}</code></h3>
								<span class="entry-perm">{listener.permission}</span>
							</div>
							{#if listener.description}
								<p class="entry-desc">{listener.description}</p>
							{/if}
							<p class="entry-meta">
								{#if listener.cooldown}Cooldown {listener.cooldown}{:else}No cooldown{/if}{#if listener.passive}, passive{/if}
							</p>
						</article>
					{/each}
				</div>
			{/if}
		{/if}
	</TabPanel>

	{#if data.permission_levels.length > 0}
		<details class="permission-help">
			<summary>Permission levels</summary>
			<dl class="permission-list">
				{#each data.permission_levels as level (level.name)}
					<div class="permission-row">
						<dt>{level.name}</dt>
						<dd>{level.description}</dd>
					</div>
				{/each}
			</dl>
		</details>
	{/if}
{/if}

<style lang="scss">
	@use 'mixins' as m;

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-3);
	}

	.status {
		margin: var(--space-3) 0 var(--space-5);
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.groups {
		display: flex;
		flex-direction: column;
		gap: var(--space-12);
	}

	.listener-list {
		display: flex;
		flex-direction: column;
	}

	.group-head {
		position: sticky;
		top: calc(var(--size-header-min-height) + var(--border-width));
		z-index: var(--z-raised);
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
		padding-block: var(--space-3);
		border-top: var(--focus-ring-width) solid var(--color-accent);
		border-bottom: var(--border-width) solid var(--color-border-strong);
		background: var(--color-bg);

		h2 {
			min-width: 0;
			overflow: hidden;
			font-size: var(--text-xl);
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}

	.group-count {
		flex: 0 0 auto;
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-sm);
		font-variant-numeric: tabular-nums;
	}

	.entry {
		padding-block: var(--space-4);
		border-bottom: var(--border-width) solid var(--color-border);

		&:last-child {
			border-bottom: 0;
		}
	}

	.entry-listener + .entry-listener {
		border-top: 0;
	}

	.entry-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);

		h3 {
			min-width: 0;
			max-width: 100%;
			font-size: var(--text-md);
		}

		code {
			display: inline-block;
			max-width: 100%;
			overflow: hidden;
			color: var(--color-text);
			font-size: var(--text-md);
			font-weight: var(--weight-semibold);
			text-overflow: ellipsis;
			white-space: nowrap;
			vertical-align: bottom;
		}
	}

	.entry-perm {
		flex: 0 0 auto;
		color: var(--color-text-muted);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.entry-desc {
		max-width: var(--width-prose);
		margin-top: var(--space-2);
		color: var(--color-text);
		font-size: var(--text-sm);
	}

	.entry-usage {
		margin-top: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		overflow-wrap: anywhere;

		code {
			color: var(--color-text-muted);
			font-size: var(--text-xs);
			overflow-wrap: anywhere;
			white-space: pre-wrap;
		}
	}

	.entry-meta {
		margin-top: var(--space-2);
		color: var(--color-text-faint);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
	}

	.examples {
		margin-top: var(--space-3);
		font-size: var(--text-sm);

		summary {
			color: var(--color-text-muted);
			font-size: var(--text-xs);
			cursor: pointer;
		}
	}

	.example-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		margin-top: var(--space-2);
	}

	.example {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		padding-block: var(--space-2);
		border-bottom: var(--border-width) solid var(--color-border);

		&:last-child {
			border-bottom: 0;
		}

		code {
			font-size: var(--text-xs);
			overflow-wrap: anywhere;
			white-space: pre-wrap;
		}
	}

	.example-sep {
		color: var(--color-text-faint);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}

	.permission-help {
		margin-top: var(--space-8);
		padding-top: var(--space-4);
		border-top: var(--border-width) solid var(--color-border);
		color: var(--color-text-muted);
		font-size: var(--text-sm);

		summary {
			color: var(--color-text);
			cursor: pointer;
			font-weight: var(--weight-medium);
		}
	}

	.permission-list {
		margin: var(--space-4) 0 0;
	}

	.permission-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-1);
		padding-block: var(--space-3);
		border-bottom: var(--border-width) solid var(--color-border);

		@include m.respond(md) {
			grid-template-columns: var(--size-permission-label-width) minmax(0, 1fr);
			gap: var(--space-4);
		}

		&:last-child {
			border-bottom: 0;
		}

		dt {
			color: var(--color-text);
			font-weight: var(--weight-medium);
		}

		dd {
			margin: 0;
			max-width: var(--width-prose);
			font-size: var(--text-sm);
		}
	}
</style>
