<script lang="ts">
	import Button from '#lib/components/Button.svelte';
	import Input from '#lib/components/Input.svelte';
	import Notice from '#lib/components/Notice.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Section from '#lib/components/Section.svelte';
	import Select from '#lib/components/Select.svelte';
	import { submitTicket } from '#lib/api/endpoints';

	const NAME_MAX = 50;
	const DESCRIPTION_MAX = 2000;

	const typeOptions = [
		{ value: 'Idea', label: 'Idea' },
		{ value: 'Issue', label: 'Issue' }
	];

	let name = $state('');
	let ticketType = $state<'Idea' | 'Issue'>('Idea');
	let description = $state('');
	let website = $state('');
	let submitting = $state(false);
	let error = $state('');
	let success = $state('');

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (submitting) return;
		error = '';
		success = '';

		const trimmedName = name.trim();
		const trimmedDescription = description.trim();
		if (!trimmedName) {
			error = 'Name is required.';
			return;
		}
		if (trimmedName.length > NAME_MAX) {
			error = `Name must be ${NAME_MAX} characters or fewer.`;
			return;
		}
		if (!trimmedDescription) {
			error = 'Description is required.';
			return;
		}
		if (trimmedDescription.length > DESCRIPTION_MAX) {
			error = `Description must be ${DESCRIPTION_MAX} characters or fewer.`;
			return;
		}

		submitting = true;
		try {
			const response = await submitTicket({
				name: trimmedName,
				type: ticketType,
				description: trimmedDescription,
				website
			});
			success = response.message || 'Ticket submitted successfully.';
			name = '';
			ticketType = 'Idea';
			description = '';
			website = '';
		} catch (err) {
			error = err instanceof Error ? err.message : 'Could not submit ticket.';
		} finally {
			submitting = false;
		}
	}
</script>

<PageHeader
	title="Submit a Ticket"
	description="Send an idea or report an issue to the pizza-son team."
/>

{#if success}
	<Notice tone="success">
		<p>{success}</p>
	</Notice>
{/if}
{#if error}
	<Notice tone="error">
		<p>{error}</p>
	</Notice>
{/if}

<Section title="Ticket details" description="Required fields are marked.">
	<form class="ticket-form" onsubmit={handleSubmit}>
		<div class="field-row">
			<Input
				label="Name (required)"
				placeholder="Your name"
				value={name}
				onValueChange={(value) => (name = value)}
				maxlength={NAME_MAX}
				required
				autocomplete="name"
				disabled={submitting}
			/>
			<Select
				label="Type"
				options={typeOptions}
				bind:value={ticketType}
				disabled={submitting}
			/>
		</div>

		<div class="field">
			<label for="ticket-description">Description (required)</label>
			<textarea
				id="ticket-description"
				placeholder="Describe your idea or issue"
				rows="8"
				maxlength={DESCRIPTION_MAX}
				required
				disabled={submitting}
				bind:value={description}
			></textarea>
			<p class="hint">{description.length} / {DESCRIPTION_MAX}</p>
		</div>

		<div class="honeypot" aria-hidden="true">
			<label for="ticket-website">Website</label>
			<input
				id="ticket-website"
				name="website"
				type="text"
				tabindex="-1"
				autocomplete="off"
				bind:value={website}
			/>
		</div>

		<div class="ticket-actions">
			<Button
				type="submit"
				variant="primary"
				disabled={submitting || !name.trim() || !description.trim()}
			>
				{submitting ? 'Submitting...' : 'Submit'}
			</Button>
		</div>
	</form>
</Section>

<style lang="scss">
	@use 'mixins' as m;

	.ticket-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-4);
		max-width: var(--width-prose);
	}

	.field-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-3);

		@include m.respond(sm) {
			grid-template-columns: minmax(0, 1fr) minmax(10rem, 14rem);
		}
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	label {
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		line-height: var(--leading-snug);
	}

	textarea {
		width: 100%;
		min-height: 10rem;
		padding: var(--space-2) var(--space-3);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		color: var(--color-text);
		font-size: var(--text-sm);
		line-height: var(--leading-normal);
		resize: vertical;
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

		&::placeholder {
			color: var(--color-text-faint);
		}
	}

	.hint {
		margin: 0;
		color: var(--color-text-faint);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.honeypot {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}

	.ticket-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-3);
	}
</style>
