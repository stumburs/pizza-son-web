<script lang="ts">
	import type { HTMLSelectAttributes } from 'svelte/elements';

	export interface SelectOption {
		value: string;
		label: string;
	}

	interface Props extends Omit<HTMLSelectAttributes, 'value'> {
		label: string;
		options: SelectOption[];
		value?: string;
		hint?: string;
		hideLabel?: boolean;
		width?: 'default' | 'search';
		onValueChange?: (value: string) => void;
	}

	const uid = $props.id();
	let {
		label,
		options,
		value = $bindable(''),
		hint,
		hideLabel = false,
		width = 'default',
		onValueChange,
		id = uid,
		class: className = '',
		...rest
	}: Props = $props();

	const hintId = $derived(hint ? `${id}-hint` : undefined);
</script>

<div class="field field-{width} {className}">
	<label for={id} class={hideLabel ? 'visually-hidden' : undefined}>{label}</label>
	<select
		{...rest}
		{id}
		bind:value
		aria-describedby={hintId}
		onchange={(event) => onValueChange?.(event.currentTarget.value)}
	>
		{#each options as option (option.value)}
			<option value={option.value}>{option.label}</option>
		{/each}
	</select>
	{#if hint}
		<p id={hintId} class="hint">{hint}</p>
	{/if}
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		width: 100%;
		max-width: var(--size-field-max);
		min-width: 0;
	}

	.field-search {
		max-width: var(--size-search-max);
	}

	label {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	select {
		width: 100%;
		min-height: var(--size-control-md);
		padding: 0 var(--space-3);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: var(--text-sm);
		transition: border-color var(--duration-fast) var(--ease-standard);

		&:hover:not(:disabled) {
			border-color: var(--color-text-faint);
		}

		&:focus {
			border-color: var(--color-accent);
		}

		&:disabled {
			opacity: 0.55;
			cursor: not-allowed;
		}
	}

	.hint {
		margin: 0;
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}
</style>
