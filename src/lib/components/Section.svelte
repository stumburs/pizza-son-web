<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		titleImage?: string;
		titleImageAlt?: string;
		description?: string;
		actions?: Snippet;
		level?: 2 | 3 | 4;
		class?: string;
		children: Snippet;
	}

	let {
		title,
		titleImage,
		titleImageAlt = '',
		description,
		actions,
		level = 2,
		class: className = '',
		children
	}: Props = $props();

	const headingId = $props.id();
	const headingTag = $derived(`h${level}` as 'h2' | 'h3' | 'h4');
</script>

<section
	class="section {className}"
	aria-labelledby={title ? headingId : undefined}
>
	{#if title || description || actions}
		<div class="section-head">
			<div class="section-titles">
				{#if title}
					<svelte:element
						this={headingTag}
						id={headingId}
						class={titleImage ? 'has-emote' : undefined}
					>
						{#if titleImage}
							<img
								class="section-title-emote"
								src={titleImage}
								alt={titleImageAlt}
								loading="lazy"
							/>
						{/if}
						<span>{title}</span>
					</svelte:element>
				{/if}
				{#if description}
					<p class="section-description">{description}</p>
				{/if}
			</div>
			{#if actions}
				<div class="section-actions">{@render actions()}</div>
			{/if}
		</div>
	{/if}
	<div class="section-body">
		{@render children()}
	</div>
</section>

<style lang="scss">
	.section {
		margin-top: var(--space-8);
		padding-top: var(--space-6);
		border-top: var(--border-width) solid var(--color-border);
	}

	.section-head {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-3);
		margin-bottom: var(--space-4);
	}

	.section-titles {
		min-width: 0;
	}

	h2,
	h3,
	h4 {
		margin: 0;
	}

	.has-emote {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.section-title-emote {
		display: block;
		flex: 0 0 auto;
		width: auto;
		max-width: none;
		height: 1em;
	}

	.section-description {
		max-width: var(--width-prose);
		margin: var(--space-1) 0 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}

	.section-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}
</style>
