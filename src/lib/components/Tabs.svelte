<script lang="ts">
	import type { TabItem } from './tabs';

	interface Props {
		tabs: TabItem[];
		value: string;
		label: string;
		onchange?: (id: string) => void;
		idPrefix?: string;
		panelId?: string;
		wrap?: boolean;
	}

	let {
		tabs,
		value = $bindable(),
		label,
		onchange,
		idPrefix = 'tabs',
		panelId,
		wrap = false
	}: Props = $props();

	let listEl: HTMLDivElement | undefined = $state();

	function select(id: string) {
		if (value === id) return;
		value = id;
		onchange?.(id);
	}

	function handleKeydown(event: KeyboardEvent) {
		const currentIndex = tabs.findIndex((tab) => tab.id === value);
		let nextIndex: number | null = null;

		if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
		else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
		else if (event.key === 'Home') nextIndex = 0;
		else if (event.key === 'End') nextIndex = tabs.length - 1;
		if (nextIndex === null) return;

		const next = tabs[nextIndex];
		if (!next) return;
		event.preventDefault();
		select(next.id);
		const buttons = listEl?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
		buttons?.[nextIndex]?.focus();
	}
</script>

<div
	class={`tabs ${wrap ? 'is-wrap' : ''}`}
	role="tablist"
	aria-label={label}
	tabindex="-1"
	bind:this={listEl}
	onkeydown={handleKeydown}
>
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			role="tab"
			id="{idPrefix}-tab-{tab.id}"
			class="tab"
			aria-selected={tab.id === value}
			aria-controls={panelId}
			tabindex={tab.id === value ? 0 : -1}
			onclick={() => select(tab.id)}
		>
			{#if tab.labelImage}
				<img class="tab-emote" src={tab.labelImage} alt={tab.label} loading="lazy" />
			{:else}
				{tab.label}
			{/if}
		</button>
	{/each}
</div>

<style lang="scss">
	.tabs {
		display: flex;
		align-items: stretch;
		gap: var(--space-1);
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: none;
		border-bottom: var(--border-width) solid var(--color-border);

		&::-webkit-scrollbar {
			display: none;
		}

		&.is-wrap {
			flex-wrap: wrap;
			row-gap: var(--space-2);
			overflow: visible;
		}
	}

	.tab {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		min-height: calc(var(--size-control-md) - var(--border-width));
		padding: 0 var(--space-3);
		border: 0;
		border-bottom: var(--focus-ring-width) solid transparent;
		border-radius: 0;
		background: transparent;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		white-space: nowrap;
		transition:
			color var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard);

		&:hover {
			color: var(--color-text);
		}

		&[aria-selected='true'] {
			color: var(--color-text);
			border-bottom-color: var(--color-accent);
		}
	}

	.tab-emote {
		display: block;
		width: auto;
		max-width: none;
		height: 1em;
	}
</style>
