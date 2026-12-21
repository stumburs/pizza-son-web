<script lang="ts">
	interface Props {
		label: string;
		value: string;
		hint?: string;
		labelImages?: string[];
	}

	let { label, value, hint, labelImages }: Props = $props();
</script>

<div class="stat">
	<dt class={`stat-label ${labelImages && labelImages.length > 0 ? 'has-emotes' : ''}`}>
		{#if labelImages && labelImages.length > 0}
			<span class="stat-label-emotes" aria-hidden="true">
				{#each labelImages as src, index (index)}
					<img class="stat-label-emote" {src} alt="" />
				{/each}
			</span>
			<span class="visually-hidden">{label}</span>
		{:else}
			{label}
		{/if}
	</dt>
	<dd class="stat-value">{value}</dd>
	{#if hint}
		<dd class="stat-hint">{hint}</dd>
	{/if}
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.stat {
		min-width: 0;
	}

	.stat-label {
		color: var(--color-text-muted);
		font-size: var(--text-xs);
		line-height: var(--leading-snug);
	}

	.stat-label.has-emotes {
		display: flex;
		align-items: center;
		min-height: var(--size-emote-label-height);
	}

	.stat-label-emotes {
		display: inline-flex;
		align-items: center;
	}

	.stat-label-emote {
		display: block;
		width: var(--size-emote-label-width);
		height: var(--size-emote-label-height);
		object-fit: contain;
	}

	.stat-label-emote + .stat-label-emote {
		margin-left: var(--size-emote-label-pair-gap);
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	.stat-value {
		margin: var(--space-1) 0 0;
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-xl);
		font-weight: var(--weight-medium);
		font-variant-numeric: tabular-nums;
		line-height: var(--leading-tight);
		overflow-wrap: anywhere;
	}

	.stat-hint {
		margin: var(--space-1) 0 0;
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}
</style>
