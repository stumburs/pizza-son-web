<script lang="ts">
	import type { Snippet } from 'svelte';
	import Footer from './Footer.svelte';
	import Header from './Header.svelte';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
</script>

<a class="skip-link" href="#main-content">Skip to content</a>
<div class="site">
	<Header />
	<main id="main-content" class="site-main" tabindex="-1">
		<div class="site-container">
			{@render children()}
		</div>
	</main>
	<Footer />
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.skip-link {
		position: fixed;
		top: var(--space-2);
		left: var(--space-2);
		z-index: var(--z-overlay);
		padding: var(--space-2) var(--space-3);
		border: var(--border-width) solid var(--color-accent);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: var(--text-sm);
		text-decoration: none;
		transform: translateY(-200%);

		&:focus {
			transform: translateY(0);
		}
	}

	.site {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
		min-height: 100dvh;
	}

	.site-main {
		flex: 1;
		padding-block: var(--space-8) var(--space-16);
		outline: none;

		@include m.respond(md) {
			padding-block: var(--space-10) var(--space-20);
		}
	}

	.site-container {
		width: 100%;
		max-width: var(--width-content);
		margin-inline: auto;
		padding-inline: var(--space-4);

		@include m.respond(md) {
			padding-inline: var(--space-6);
		}
	}
</style>
