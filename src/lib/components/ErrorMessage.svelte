<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		message: string;
		title?: string;
		children?: Snippet;
	}

	let { message, title = 'Something went wrong', children }: Props = $props();
</script>

<div class="error-message" role="alert">
	<p class="error-title">{title}</p>
	<p class="error-text">{message}</p>
	{#if children}
		<div class="error-actions">{@render children()}</div>
	{/if}
</div>

<style lang="scss">
	.error-message {
		margin-block: var(--space-4);
		padding: var(--space-4);
		border: var(--border-width) solid var(--color-danger);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);
		font-size: var(--text-sm);
	}

	.error-title {
		margin: 0;
		color: var(--color-danger);
		font-weight: var(--weight-semibold);
	}

	.error-text {
		margin: var(--space-1) 0 0;
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}

	.error-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
