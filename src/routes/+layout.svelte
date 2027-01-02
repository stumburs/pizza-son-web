<script lang="ts">
	import { page } from '$app/state';
	import Layout from '#lib/components/Layout.svelte';
	import '#lib/styles/global.scss';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const titles: Record<string, string> = {
		'/bertstats': 'Bert stats',
		'/bertle': 'Bertle',
		'/quotes': 'Quotes',
		'/docs': 'Docs',
		'/vote': 'Bert vote',
		'/place': 'Place',
		'/panel': 'Panel',
		'/ticket': 'Submit a Ticket'
	};

	function pageTitle(pathname: string): string {
		const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
		if (path === '/') return 'pizza-son';
		const name = titles[path];
		return name ? `pizza-son | ${name}` : 'pizza-son | Not found';
	}

	const title = $derived(pageTitle(page.url.pathname));
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>

<Layout>
	{@render children()}
</Layout>
