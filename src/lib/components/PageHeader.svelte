<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title: string;
		description?: string;
		children?: Snippet;
	}

	let { title, description, children }: Props = $props();
</script>

<header class="page-header">
	<div class="page-header-text">
		<h1>{title}</h1>
		{#if description}
			<p class="page-description">{description}</p>
		{/if}
	</div>
	{#if children}
		<div class="page-actions">{@render children()}</div>
	{/if}
</header>

<style lang="scss">
	.page-header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.page-header-text {
		min-width: 0;
	}

	h1 {
		margin: 0;
		font-size: var(--text-2xl);
	}

	.page-description {
		max-width: var(--width-prose);
		margin: var(--space-2) 0 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.page-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
