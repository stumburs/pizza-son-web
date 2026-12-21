<script lang="ts">
	import { page } from '$app/state';
	import Link from '#lib/components/Link.svelte';

	const ERROR_EMOTE_URL = 'https://cdn.7tv.app/emote/01K6B3Y3SG5ZBAWXXVKX7BKBE5/4x.webp';
	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? 'pizza-son | Not found' : `pizza-son | Error ${page.status}`}</title>
</svelte:head>

<div class="page-error">
	<div class="error-inner">
		<img class="error-emote" src={ERROR_EMOTE_URL} alt="pizza-son emote" />
		<h1>{notFound ? '404 - page not found' : `${page.status} - something went wrong`}</h1>
		<p>
			{notFound ? "This page doesn't exist. Maybe a bert ate it." : 'The page could not be loaded.'}
		</p>
		<Link href="/">take me home</Link>
	</div>
</div>

<style lang="scss">
	:global(.site-main:has(> .site-container > .page-error)) {
		display: flex;
		padding-block: var(--space-8);
	}

	:global(.site-main:has(> .site-container > .page-error) > .site-container) {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
	}

	.page-error {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: center;
		width: 100%;
		padding-block: var(--space-8);
		font-family: var(--font-comic);
		text-align: center;
	}

	.error-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-4);
		max-width: var(--size-error-inner-max);
	}

	.error-emote {
		display: block;
		width: auto;
		max-width: none;
		height: var(--size-error-emote);
	}

	h1 {
		margin: 0;
		font-size: var(--text-3xl);
		font-weight: var(--weight-semibold);
		line-height: var(--leading-tight);
	}

	p {
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-lg);
		line-height: var(--leading-normal);
	}
</style>
