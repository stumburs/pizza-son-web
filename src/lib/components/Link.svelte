<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		href: string;
		external?: boolean;
		muted?: boolean;
		current?: boolean;
		strong?: boolean;
		class?: string;
		title?: string;
		children?: Snippet;
	}

	let {
		href,
		external = false,
		muted = false,
		current = false,
		strong = false,
		class: className = '',
		title,
		children
	}: Props = $props();
</script>

<a
	{href}
	{title}
	class="link {muted ? 'muted' : ''} {current ? 'current' : ''} {strong ? 'strong' : ''} {className}"
	aria-current={current ? 'page' : undefined}
	target={external ? '_blank' : undefined}
	rel={external ? 'noopener noreferrer' : undefined}
>
	{@render children?.()}
</a>

<style lang="scss">
	.link {
		color: var(--color-accent);
		text-decoration: underline;
		text-decoration-thickness: var(--border-width);
		text-underline-offset: var(--size-link-underline-offset);
		transition: color var(--duration-fast) var(--ease-standard);

		&:hover {
			color: var(--color-accent-hover);
		}
	}

	.link.strong {
		color: var(--color-text);
		font-weight: var(--weight-semibold);
		text-decoration: none;

		&:hover {
			color: var(--color-accent);
		}
	}

	.muted {
		color: var(--color-text-muted);
		text-decoration: none;

		&:hover {
			color: var(--color-text);
			text-decoration: underline;
			text-decoration-thickness: var(--border-width);
			text-underline-offset: var(--space-2);
		}
	}

	.current {
		color: var(--color-text);
		text-decoration: underline;
		text-decoration-color: var(--color-accent);
		text-decoration-thickness: var(--focus-ring-width);
		text-underline-offset: var(--space-2);

		&:hover {
			color: var(--color-text);
		}
	}
</style>
