<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';

	interface Props extends HTMLButtonAttributes {
		variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
		size?: 'sm' | 'md';
		children?: Snippet;
	}

	let {
		variant = 'secondary',
		size = 'md',
		type = 'button',
		class: className = '',
		children,
		...rest
	}: Props = $props();
</script>

<button {type} class="button button-{variant} button-{size} {className}" {...rest}>
	{@render children?.()}
</button>

<style lang="scss">
	.button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--size-control-md);
		padding: 0 var(--space-4);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		line-height: var(--leading-tight);
		text-decoration: none;
		white-space: nowrap;
		transition:
			background-color var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard),
			color var(--duration-fast) var(--ease-standard);

		&:hover:not(:disabled) {
			background: var(--color-surface-hover);
			border-color: var(--color-text-faint);
		}

		&:disabled {
			opacity: 0.55;
		}
	}

	.button-primary {
		background: var(--color-accent);
		border-color: var(--color-accent);
		color: var(--color-on-accent);

		&:hover:not(:disabled) {
			background: var(--color-accent-hover);
			border-color: var(--color-accent-hover);
			color: var(--color-on-accent);
		}
	}

	.button-danger {
		background: var(--color-danger);
		border-color: var(--color-danger);
		color: var(--color-on-danger);

		&:hover:not(:disabled) {
			background: var(--color-danger-hover);
			border-color: var(--color-danger-hover);
			color: var(--color-on-danger);
		}
	}

	.button-quiet {
		background: transparent;
		border-color: transparent;
		color: var(--color-text-muted);

		&:hover:not(:disabled) {
			background: transparent;
			border-color: transparent;
			color: var(--color-text);
		}
	}

	.button-sm {
		min-height: var(--size-control-sm);
		padding: 0 var(--space-3);
		font-size: var(--text-xs);
	}
</style>
