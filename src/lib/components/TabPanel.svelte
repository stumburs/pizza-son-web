<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		idPrefix: string;
		value: string;
		children: Snippet;
	}

	let { idPrefix, value, children }: Props = $props();
</script>

<div
	class="tab-panel"
	id="{idPrefix}-panel"
	role="tabpanel"
	aria-labelledby="{idPrefix}-tab-{value}"
	tabindex="0"
>
	{@render children()}
</div>

<style lang="scss">
	.tab-panel {
		margin-top: var(--space-6);
	}
</style>
