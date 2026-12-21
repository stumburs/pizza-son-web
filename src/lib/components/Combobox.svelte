<script lang="ts">
	import { onMount } from 'svelte';
	import type { ComboboxOption } from './combobox';

	interface Props {
		label: string;
		value?: string;
		options: ComboboxOption[];
		placeholder?: string;
		emptyMessage?: string;
		hint?: string;
		maxItems?: number;
		hideLabel?: boolean;
		filterable?: boolean;
		id?: string;
		onSelect?: (value: string) => void;
	}

	const uid = $props.id();
	let {
		label,
		value = $bindable(''),
		options,
		placeholder,
		emptyMessage = 'No matches.',
		hint,
		maxItems = 20,
		hideLabel = false,
		filterable = true,
		id = uid,
		onSelect
	}: Props = $props();

	let rootEl: HTMLDivElement | undefined = $state();
	let listEl: HTMLUListElement | undefined = $state();
	let open = $state(false);
	let filter = $state('');
	let activeIndex = $state(-1);

	const listId = $derived(`${id}-listbox`);
	const hintId = $derived(hint ? `${id}-hint` : undefined);

	const filteredOptions = $derived.by(() => {
		const needle = filter.trim().toLowerCase();
		const matches = needle
			? options.filter(
					(option) =>
						option.label.toLowerCase().includes(needle) ||
						option.value.toLowerCase().includes(needle)
				)
			: options;
		return matches.slice(0, Math.max(1, maxItems));
	});

	function optionId(index: number): string {
		return `${id}-option-${index}`;
	}

	function openList() {
		if (open) return;
		open = true;
		filter = '';
		activeIndex = -1;
	}

	function closeList() {
		open = false;
		activeIndex = -1;
	}

	function choose(option: ComboboxOption) {
		value = option.value;
		closeList();
		filter = '';
		onSelect?.(option.value);
	}

	function handleInput(event: Event) {
		filter = event.currentTarget instanceof HTMLInputElement ? event.currentTarget.value : '';
		open = true;
		activeIndex = -1;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (!open) {
				open = true;
				filter = '';
				activeIndex = filteredOptions.length > 0 ? 0 : -1;
				return;
			}
			if (filteredOptions.length > 0) {
				activeIndex = activeIndex < filteredOptions.length - 1 ? activeIndex + 1 : 0;
			}
			return;
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			if (!open) {
				open = true;
				filter = '';
				activeIndex = filteredOptions.length > 0 ? filteredOptions.length - 1 : -1;
				return;
			}
			if (filteredOptions.length > 0) {
				activeIndex = activeIndex > 0 ? activeIndex - 1 : filteredOptions.length - 1;
			}
			return;
		}
		if (event.key === 'Enter') {
			if (open && activeIndex >= 0) {
				const option = filteredOptions[activeIndex];
				if (option) {
					event.preventDefault();
					choose(option);
				}
				return;
			}
			open = false;
			return;
		}
		if (event.key === 'Escape') {
			if (open) {
				event.preventDefault();
				closeList();
			}
			return;
		}
		if (event.key === 'Tab') {
			open = false;
			return;
		}
		if (event.key === 'Home' && open) {
			event.preventDefault();
			activeIndex = 0;
			return;
		}
		if (event.key === 'End' && open) {
			event.preventDefault();
			activeIndex = filteredOptions.length - 1;
		}
	}

	onMount(() => {
		function handlePointerDown(event: PointerEvent) {
			if (!open || !rootEl) return;
			if (event.target instanceof Node && rootEl.contains(event.target)) return;
			closeList();
		}
		document.addEventListener('pointerdown', handlePointerDown, true);
		return () => document.removeEventListener('pointerdown', handlePointerDown, true);
	});

	$effect(() => {
		if (!open || activeIndex < 0) return;
		const optionEl = listEl?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
		optionEl?.scrollIntoView({ block: 'nearest' });
	});
</script>

<div class="combobox" bind:this={rootEl}>
	<label for={id} class={hideLabel ? 'visually-hidden' : undefined}>{label}</label>
	<div class="control">
		<input
			{id}
			type="text"
			{placeholder}
			role="combobox"
			autocomplete="off"
			spellcheck="false"
			readonly={!filterable}
			aria-expanded={open}
			aria-controls={open ? listId : undefined}
			aria-autocomplete="list"
			aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
			aria-describedby={hintId}
			bind:value
			oninput={handleInput}
			onfocus={openList}
			onclick={openList}
			onkeydown={handleKeydown}
		/>
		{#if open}
			<ul class="options" id={listId} role="listbox" aria-label={label} bind:this={listEl}>
				{#if filteredOptions.length === 0}
					<li class="empty" role="presentation">{emptyMessage}</li>
				{:else}
					{#each filteredOptions as option, index (option.value)}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<li
							class={`option ${index === activeIndex ? 'is-active' : ''}`}
							id={optionId(index)}
							role="option"
							aria-selected={index === activeIndex}
							data-index={index}
							onmousedown={(event) => event.preventDefault()}
							onclick={() => choose(option)}
							onmouseenter={() => (activeIndex = index)}
						>
							<span class="option-label">{option.label}</span>
							{#if option.detail}
								<span class="option-detail">{option.detail}</span>
							{/if}
						</li>
					{/each}
				{/if}
			</ul>
		{/if}
	</div>
	{#if hint}
		<p id={hintId} class="hint">{hint}</p>
	{/if}
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.combobox {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		width: 100%;
		max-width: var(--size-field-max);
		min-width: 0;
	}

	label {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	.control {
		position: relative;
	}

	input {
		display: block;
		width: 100%;
		min-height: var(--size-control-md);
		padding: 0 var(--space-3);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: var(--text-sm);
		transition: border-color var(--duration-fast) var(--ease-standard);

		&:hover {
			border-color: var(--color-text-faint);
		}

		&:focus {
			border-color: var(--color-accent);
		}

		&::placeholder {
			color: var(--color-text-faint);
		}

		&[readonly] {
			cursor: pointer;
		}
	}

	.hint {
		margin: 0;
		color: var(--color-text-faint);
		font-size: var(--text-xs);
	}

	.options {
		position: absolute;
		top: calc(100% + var(--space-1));
		left: 0;
		right: 0;
		z-index: var(--z-dropdown);
		max-height: var(--size-combobox-list-max);
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
	}

	.option {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		padding: var(--space-2) var(--space-3);
		cursor: pointer;
		font-size: var(--text-sm);
		line-height: var(--leading-snug);

		&.is-active {
			background: var(--color-surface-hover);

			.option-label {
				color: var(--color-accent);
			}
		}
	}

	.option-label {
		min-width: 0;
		overflow: hidden;
		color: var(--color-text);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.option-detail {
		flex: 0 0 auto;
		color: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.empty {
		padding: var(--space-2) var(--space-3);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}
</style>
