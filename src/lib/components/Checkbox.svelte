<script lang="ts">
	interface Props {
		label: string;
		checked?: boolean;
		disabled?: boolean;
		hideLabel?: boolean;
		hint?: string;
		id?: string;
		onchange?: (checked: boolean) => void;
	}

	const uid = $props.id();
	let {
		label,
		checked = false,
		disabled = false,
		hideLabel = false,
		hint,
		id = uid,
		onchange
	}: Props = $props();

	const hintId = $derived(hint ? `${id}-hint` : undefined);
</script>

<div class="checkbox-field">
	<label class="checkbox" for={id}>
		<input
			{id}
			type="checkbox"
			{checked}
			{disabled}
			aria-describedby={hintId}
			onchange={(event) => onchange?.(event.currentTarget.checked)}
		/>
		<span class={hideLabel ? 'visually-hidden' : undefined}>{label}</span>
	</label>
	{#if hint}
		<p id={hintId} class="hint">{hint}</p>
	{/if}
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.checkbox-field {
		min-width: 0;
	}

	.checkbox {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-text);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
		cursor: pointer;

		&:has(input:disabled) {
			cursor: not-allowed;
		}
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	input:disabled {
		opacity: 0.55;
	}

	.hint {
		margin: var(--space-1) 0 0;
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}
</style>
