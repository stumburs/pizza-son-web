<script lang="ts">
	import HoverEmotes from './HoverEmotes.svelte';
	import Link from './Link.svelte';
	import type { TableColumn, TableRowData, TableSortState } from './table';

	interface Props {
		columns: TableColumn[];
		rows: TableRowData[];
		label: string;
		sort?: TableSortState | null;
		onSort?: (key: string) => void;
		maxHeight?: string;
		stickyHeader?: boolean;
	}

	let {
		columns,
		rows,
		label,
		sort = null,
		onSort,
		maxHeight,
		stickyHeader = false
	}: Props = $props();

	// Minimum characters used to size columns. Text columns flex into leftover
	// space, while long unbroken values are clipped with an ellipsis.
	const RANK_LABEL = '#';
	const MIN_COL_CHARS = 4;
	const MAX_NUM_CHARS = 14;
	const MAX_TEXT_MIN_CHARS = 12;
	const MAX_TEXT_CHARS = 22;

	const layout = $derived.by(() => {
		const widths: (string | undefined)[] = [];
		const minParts: string[] = [];

		function imageLabelWidth(count: number, sortable: boolean): string {
			const parts = Array.from({ length: count }, () => 'var(--size-emote-label-width)');
			if (count > 1) {
				parts.push(
					...Array.from({ length: count - 1 }, () => 'var(--size-emote-label-pair-gap)')
				);
			}
			if (sortable) parts.push('var(--space-1)', 'var(--size-sort-mark)');
			parts.push('var(--space-6)');
			return `calc(${parts.join(' + ')})`;
		}

		columns.forEach((column, index) => {
			if (column.label === RANK_LABEL) {
				widths.push('var(--size-table-rank-width)');
				minParts.push('var(--size-table-rank-width)');
				return;
			}

			const labelImages = column.labelImages ?? [];
			const hasImages = labelImages.length > 0;
			const imageWidth = hasImages ? imageLabelWidth(labelImages.length, Boolean(column.sortKey)) : null;
			let maxLen = hasImages ? 0 : column.label.length;
			let maxValueLen = 0;
			for (const row of rows) {
				const len = row.cells[index]?.text.length ?? 0;
				if (len > maxLen) maxLen = len;
				if (len > maxValueLen) maxValueLen = len;
			}

			const limit = column.numeric ? MAX_NUM_CHARS : MAX_TEXT_MIN_CHARS;
			// Numeric cells use monospace digits, which are a little wider than
			// the column's ch unit, so allow one extra character for them.
			const headerChars = hasImages ? MIN_COL_CHARS : column.label.length + (column.sortKey ? 2 : 1);
			const chars = column.numeric
				? Math.min(Math.max(headerChars, maxValueLen + 1, MIN_COL_CHARS), limit)
				: Math.min(Math.max(maxLen, MIN_COL_CHARS), limit);
			const textWidth = `calc(${chars}ch + var(--space-6))`;
			const minWidth = imageWidth ? `max(${textWidth}, ${imageWidth})` : textWidth;
			minParts.push(minWidth);
			widths.push(column.numeric ? minWidth : undefined);
		});

		return {
			widths,
			minWidth: minParts.length > 0 ? `calc(${minParts.join(' + ')})` : undefined
		};
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	class={`table-wrap ${maxHeight ? 'is-scrollable' : ''} ${stickyHeader ? 'is-sticky' : ''}`}
	role="region"
	aria-label={label}
	tabindex="0"
	style={maxHeight ? `max-height: ${maxHeight}` : undefined}
>
	<table class="data-table" style={layout.minWidth ? `min-width: ${layout.minWidth}` : undefined}>
		<caption class="visually-hidden">{label}</caption>
		<colgroup>
			{#each columns as column, index (column.label)}
				<col style={layout.widths[index] ? `width: ${layout.widths[index]}` : undefined} />
			{/each}
		</colgroup>
		<thead>
			<tr>
				{#each columns as column (column.label)}
					<th
						scope="col"
						class={column.numeric ? 'num' : undefined}
						aria-sort={column.sortKey && sort?.key === column.sortKey
							? sort.direction === 'asc'
								? 'ascending'
								: 'descending'
							: undefined}
					>
						{#if column.sortKey}
							<button
								type="button"
								class={`th-sort ${column.sortKey === sort?.key ? 'is-sorted' : ''}`}
								onclick={() => {
									if (column.sortKey) onSort?.(column.sortKey);
								}}
							>
								{#if column.labelImages && column.labelImages.length > 0}
									<span class="th-emotes" aria-hidden="true">
										{#each column.labelImages as src, imageIndex (imageIndex)}
											<img class="th-emote" {src} alt="" loading="lazy" />
										{/each}
									</span>
									<span class="visually-hidden">{column.label}</span>
								{:else}
									{column.label}
								{/if}
								<span
									class={`sort-mark ${column.sortKey === sort?.key ? (sort?.direction === 'asc' ? 'is-asc' : 'is-desc') : ''}`}
									aria-hidden="true"
								></span>
							</button>
						{:else if column.labelImages && column.labelImages.length > 0}
							<span class="th-emotes" aria-hidden="true">
								{#each column.labelImages as src, imageIndex (imageIndex)}
									<img class="th-emote" {src} alt="" loading="lazy" />
								{/each}
							</span>
							<span class="visually-hidden">{column.label}</span>
						{:else}
							{column.label}
						{/if}
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each rows as row, rowIndex (rowIndex)}
				<tr>
					{#each row.cells as cell, cellIndex (cellIndex)}
						<td class={columns[cellIndex]?.numeric ? 'num' : undefined}>
							<div class="cell-inner">
								{#if cell.dot}
									<span class={`cell-dot cell-dot-${cell.dot}`} aria-hidden="true"></span>
									<span class="visually-hidden">{cell.dot === 'live' ? 'Live' : 'Offline'}: </span>
								{/if}
								{#if cell.emotes && cell.emotes.length > 0}
									<HoverEmotes srcs={cell.emotes} label={cell.text} size="table" />
								{:else}
									{#if cell.images && cell.images.length > 0}
										<span class="cell-emotes">
											<HoverEmotes srcs={cell.images} label={cell.text} size="cell" />
										</span>
									{:else if cell.image}
										<span class="cell-emotes">
											<HoverEmotes srcs={[cell.image]} label={cell.text} size="cell" />
										</span>
									{/if}
									<span
										class="cell-text"
										title={cell.text.length > MAX_TEXT_CHARS ? cell.text : undefined}
									>
										{#if cell.href}
											<Link href={cell.href} strong={cell.linkVariant === 'strong'}>{cell.text}</Link>
										{:else}
											{cell.text}
										{/if}
									</span>
								{/if}
							</div>
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style lang="scss">
	@use '../styles/mixins' as m;

	.table-wrap {
		width: 100%;
		overflow-x: auto;
		overflow-y: hidden;

		&.is-scrollable {
			overflow-y: auto;
		}
	}

	.table-wrap.is-sticky th {
		position: sticky;
		top: 0;
		z-index: 1;
		background: var(--color-bg-subtle);
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	.data-table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}

	th {
		padding: var(--space-2) var(--space-3);
		overflow: hidden;
		color: var(--color-text-muted);
		font-size: var(--text-xs);
		font-weight: var(--weight-medium);
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
		border-bottom: var(--border-width) solid var(--color-border-strong);
	}

	.th-emotes {
		display: inline-flex;
		align-items: center;
		vertical-align: middle;
	}

	.th-emote {
		display: block;
		width: var(--size-emote-label-width);
		height: var(--size-emote-label-height);
		object-fit: contain;
	}

	.th-emote + .th-emote {
		margin-left: var(--size-emote-label-pair-gap);
	}

	.th-sort {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		max-width: 100%;
		padding: 0;
		border: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;

		&:hover,
		&.is-sorted {
			color: var(--color-text);
		}
	}

	.sort-mark {
		display: inline-block;
		flex: 0 0 auto;
		width: var(--size-sort-mark);
		height: var(--size-sort-mark);
		border-right: var(--border-width) solid currentColor;
		border-bottom: var(--border-width) solid currentColor;
		opacity: 0.45;
		transform: rotate(45deg);
		transition:
			transform var(--duration-fast) var(--ease-standard),
			opacity var(--duration-fast) var(--ease-standard);

		&.is-asc {
			color: var(--color-accent);
			opacity: 1;
			transform: rotate(225deg);
		}

		&.is-desc {
			color: var(--color-accent);
			opacity: 1;
		}
	}

	.th-sort:hover .sort-mark {
		opacity: 1;
	}

	td {
		padding: var(--space-2) var(--space-3);
		vertical-align: middle;
		border-bottom: var(--border-width) solid var(--color-border);
	}

	.cell-inner {
		display: flex;
		align-items: center;
		min-width: 0;
	}

	.cell-text {
		flex: 1 1 auto;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	th:first-child,
	td:first-child {
		padding-left: 0;
	}

	th:last-child,
	td:last-child {
		padding-right: 0;
	}

	tbody tr:last-child td {
		border-bottom: 0;
	}

	tbody tr {
		transition: background-color var(--duration-fast) var(--ease-standard);

		&:hover {
			background: var(--color-bg-subtle);
		}
	}

	.num {
		text-align: right;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.cell-emotes {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		margin-right: var(--space-1);
	}

	.cell-dot {
		display: inline-block;
		flex: 0 0 auto;
		width: var(--size-status-dot);
		height: var(--size-status-dot);
		margin-right: var(--space-2);
		border-radius: var(--radius-circle);
		background: var(--color-text-faint);
	}

	.cell-dot-live {
		background: var(--color-success);
	}
</style>
