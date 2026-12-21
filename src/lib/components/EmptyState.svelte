<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		message: string | Snippet;
		children?: Snippet;
	}

	let { title, message, children }: Props = $props();
</script>

<div class="empty-state">
	{#if title}
		<p class="empty-title">{title}</p>
	{/if}
	{#if typeof message === 'string'}
		<p class="empty-message">{message}</p>
	{:else}
		<p class="empty-message">{@render message()}</p>
	{/if}
	{#if children}
		<div class="empty-actions">{@render children()}</div>
	{/if}
</div>

<style lang="scss">
	.empty-state {
		margin-block: var(--space-4);
		padding: var(--space-5);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);
	}

	.empty-title {
		margin: 0 0 var(--space-1);
		color: var(--color-text);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
	}

	.empty-message {
		margin: 0;
		max-width: var(--width-prose);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.empty-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
