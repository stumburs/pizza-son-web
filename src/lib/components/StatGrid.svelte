<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
</script>

<dl class="stat-grid">
	{@render children()}
</dl>

<style lang="scss">
	.stat-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(var(--size-stat-min), 1fr));
		gap: var(--space-5) var(--space-6);
		margin: 0;
	}
</style>
