<script lang="ts">
	import Nav from './Nav.svelte';
</script>

<header class="site-header">
	<div class="header-inner">
		<a class="brand" href="/" aria-label="pizza-son home">pizza-son</a>
		<Nav />
	</div>
</header>

<style lang="scss">
	@use '../styles/mixins' as m;

	.site-header {
		position: sticky;
		top: 0;
		z-index: var(--z-sticky);
		border-bottom: var(--border-width) solid var(--color-border);
		background: var(--color-bg);
	}

	.header-inner {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		width: 100%;
		max-width: var(--width-content);
		min-height: var(--size-header-min-height);
		margin-inline: auto;
		padding-inline: var(--space-4);

		@include m.respond(md) {
			gap: var(--space-8);
			padding-inline: var(--space-6);
		}
	}

	.brand {
		flex: 0 0 auto;
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-md);
		font-weight: var(--weight-semibold);
		letter-spacing: var(--tracking-tight);
		text-decoration: none;

		&:hover {
			color: var(--color-text);
		}
	}
</style>
