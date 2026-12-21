<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		tone?: 'info' | 'warning' | 'error' | 'success';
		children: Snippet;
	}

	let { tone = 'info', children }: Props = $props();
</script>

<div class="notice notice-{tone}" role={tone === 'error' ? 'alert' : 'status'}>
	{@render children()}
</div>

<style lang="scss">
	.notice {
		margin-block: var(--space-4);
		padding: var(--space-3) var(--space-4);
		border: var(--border-width) solid var(--color-border);
		border-radius: var(--radius-sm);
		background: var(--color-bg-subtle);
		color: var(--color-text);
		font-size: var(--text-sm);

		:global(p) {
			margin: 0;
		}

		:global(p + p) {
			margin-top: var(--space-2);
		}
	}

	.notice-warning {
		border-color: var(--color-warning);
	}

	.notice-error {
		border-color: var(--color-danger);
	}

	.notice-success {
		border-color: var(--color-success);
	}
</style>
