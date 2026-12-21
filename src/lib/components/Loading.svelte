<script lang="ts">
	interface Props {
		label?: string;
	}

	let { label }: Props = $props();
</script>

<p class="loading" role="status" aria-live="polite">
	Loading{label ? ` ${label}` : ''}...
</p>

<style lang="scss">
	.loading {
		margin: 0;
		padding-block: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}
</style>
