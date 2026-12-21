<script lang="ts">
	import { onMount, tick } from 'svelte';

	interface Props {
		srcs: string[];
		label: string;
		size?: 'feed' | 'list' | 'table' | 'cell';
	}

	let { srcs, label, size = 'table' }: Props = $props();

	let tip = $state<{ left: number; top: number } | null>(null);
	let tipEl: HTMLDivElement | undefined = $state();
	const TIP_EDGE = 8;

	async function showTip(event: MouseEvent) {
		const target = event.currentTarget;
		if (!(target instanceof HTMLElement)) return;
		const rect = target.getBoundingClientRect();
		const left = rect.left + rect.width / 2;
		const top = rect.top;
		tip = { left, top };
		await tick();
		const el = tipEl;
		if (!el || !tip) return;
		const half = el.offsetWidth / 2;
		const clamped = Math.min(
			Math.max(left, half + TIP_EDGE),
			window.innerWidth - half - TIP_EDGE
		);
		if (clamped !== tip.left) tip = { ...tip, left: clamped };
	}

	function hideTip() {
		tip = null;
	}

	function hideBrokenImage(event: Event) {
		const image = event.currentTarget as HTMLImageElement | null;
		if (image) image.hidden = true;
	}

	onMount(() => {
		const hide = () => hideTip();
		window.addEventListener('scroll', hide, true);
		window.addEventListener('resize', hide);
		return () => {
			window.removeEventListener('scroll', hide, true);
			window.removeEventListener('resize', hide);
		};
	});
</script>

<span class={`hover-emotes size-${size}`}>
	<span class="visually-hidden">{label}</span>
	<span
		class="hover-emote"
		aria-hidden="true"
		onmouseenter={(event) => void showTip(event)}
		onmouseleave={hideTip}
	>
		{#each srcs as src, index (index)}
			<img class="hover-emote-img" {src} alt="" loading="lazy" onerror={hideBrokenImage} />
		{/each}
	</span>
	{#if tip}
		<div
			class="hover-emote-tip"
			bind:this={tipEl}
			aria-hidden="true"
			style={`left: ${tip.left}px; top: ${tip.top}px`}
		>
			{label}
		</div>
	{/if}
</span>

<style lang="scss">
	@use '../styles/mixins' as m;

	.hover-emotes {
		display: inline-flex;
		align-items: center;
		justify-content: center;
	}

	.size-feed {
		--hover-emote-size: var(--size-emote-feed);
	}

	.size-list {
		--hover-emote-size: var(--size-emote-list);
	}

	.size-table {
		--hover-emote-size: var(--size-emote-md);
	}

	.size-cell {
		--hover-emote-size: var(--size-emote-sm);
	}

	.hover-emote {
		display: inline-flex;
		flex: 0 0 auto;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		transition: transform var(--duration-fast) var(--ease-standard);
	}

	.hover-emote-img {
		display: block;
		width: auto;
		max-width: none;
		height: var(--hover-emote-size);
	}

	.hover-emote:hover {
		transform: scale(1.2);
	}

	@media (prefers-reduced-motion: reduce) {
		.hover-emote:hover {
			transform: none;
		}
	}

	.hover-emote-tip {
		position: fixed;
		z-index: var(--z-overlay);
		max-width: min(var(--size-emote-tooltip-max), calc(100vw - var(--space-8)));
		padding: var(--space-1) var(--space-2);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		line-height: var(--leading-snug);
		text-align: center;
		overflow-wrap: anywhere;
		white-space: normal;
		pointer-events: none;
		transform: translate(-50%, calc(-100% - var(--space-2)));
	}

	.visually-hidden {
		@include m.visually-hidden;
	}
</style>
