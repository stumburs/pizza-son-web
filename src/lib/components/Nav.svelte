<script lang="ts">
	import { page } from '$app/state';

	interface NavLink {
		href: string;
		label: string;
		external?: boolean;
	}

	const links: NavLink[] = [
		{ href: '/', label: 'Overview' },
		{ href: '/bertstats', label: 'Bert stats' },
		{ href: '/bertle', label: 'Bertle' },
		{ href: '/quotes', label: 'Quotes' },
		{ href: '/docs', label: 'Docs' },
		{ href: '/vote', label: 'Vote' },
		{ href: '/place', label: 'Place' },
		{ href: '/panel', label: 'Panel' },
		{ href: 'https://ko-fi.com/stumburs', label: 'Support', external: true },
		{ href: '/ticket', label: 'Submit a Ticket' }
	];

	function isActive(href: string, pathname: string): boolean {
		if (href === '/') return pathname === '/';
		return pathname === href || pathname.startsWith(`${href}/`);
	}
</script>

<nav class="nav" aria-label="Main">
	<ul class="nav-list">
		{#each links as link (link.href)}
			<li>
				<a
					class={`nav-link ${!link.external && isActive(link.href, page.url.pathname) ? 'active' : ''}`}
					href={link.href}
					target={link.external ? '_blank' : undefined}
					rel={link.external ? 'noopener noreferrer' : undefined}
					aria-current={!link.external && isActive(link.href, page.url.pathname) ? 'page' : undefined}
				>
					{link.label}
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style lang="scss">
	@use '../styles/mixins' as m;

	.nav {
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: none;

		&::-webkit-scrollbar {
			display: none;
		}
	}

	.nav-list {
		display: flex;
		align-items: stretch;
		gap: var(--space-1);
		margin: 0;
		list-style: none;

		@include m.respond(md) {
			gap: var(--space-2);
		}
	}

	.nav-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--size-header-min-height);
		padding: 0 var(--space-2);
		border-bottom: var(--focus-ring-width) solid transparent;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
		text-decoration: none;
		white-space: nowrap;
		transition:
			color var(--duration-fast) var(--ease-standard),
			border-color var(--duration-fast) var(--ease-standard);

		@include m.respond(md) {
			padding: 0 var(--space-3);
		}

		&:hover {
			color: var(--color-text);
		}

		&.active {
			color: var(--color-text);
			border-bottom-color: var(--color-accent);
		}
	}
</style>
