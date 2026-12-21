<script lang="ts">
	import { tick } from 'svelte';
	import type { ChartPoint } from '../utils/data';
	import { formatNumber } from '../utils/format';

	interface Props {
		title: string;
		points: ChartPoint[];
		type?: 'line' | 'bar';
		horizontal?: boolean;
		valueLabel?: string;
	}

	let { title, points, type = 'line', horizontal = false, valueLabel }: Props = $props();

	const SVG_W = 600;
	const VERTICAL_H = 220;
	const PAD_LEFT = 56;
	const PAD_RIGHT = 18;
	const PAD_TOP = 16;
	const PAD_BOTTOM = 34;
	const H_PAD_LEFT = 168;
	const H_PAD_RIGHT = 64;
	const H_PAD_TOP = 10;
	const H_PAD_BOTTOM = 10;
	const ROW_H = 28;
	const BAR_H = 16;
	const MAX_H_LABEL = 24;

	interface HorizontalChart {
		kind: 'horizontal';
		height: number;
		left: number;
		rows: {
			label: string;
			short: string;
			value: number;
			y: number;
			barY: number;
			barW: number;
			valueX: number;
		}[];
	}

	interface VerticalChart {
		kind: 'vertical';
		height: number;
		plotLeft: number;
		plotRight: number;
		plotTop: number;
		plotBottom: number;
		ticks: { value: number; y: number }[];
		points: { label: string; value: number; x: number; y: number; barX: number; barW: number }[];
		linePath: string;
		xTicks: { label: string; x: number; anchor: 'start' | 'middle' | 'end' }[];
	}

	type ParsedPointDate =
		| { kind: 'datetime'; date: Date }
		| { kind: 'date'; date: Date }
		| { kind: 'time' };

	type ChartGeometry = HorizontalChart | VerticalChart | { kind: 'empty' };

	const DAY_MS = 24 * 60 * 60 * 1000;

	function shortLabel(label: string): string {
		if (label.includes(' ')) {
			const parts = label.split(' ');
			return parts[parts.length - 1] ?? label;
		}
		const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
		if (dateMatch) return `${dateMatch[2] ?? ''}/${dateMatch[3] ?? ''}`;
		return label;
	}

	function truncateLabel(label: string, maxLength: number): string {
		return label.length > maxLength ? `${label.slice(0, maxLength - 3)}...` : label;
	}

	function parsePointDate(label: string): ParsedPointDate | null {
		const dateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?$/.exec(label);
		if (dateTimeMatch) {
			const date = new Date(
				Number(dateTimeMatch[1]),
				Number(dateTimeMatch[2]) - 1,
				Number(dateTimeMatch[3]),
				Number(dateTimeMatch[4]),
				Number(dateTimeMatch[5])
			);
			if (!Number.isNaN(date.getTime())) return { kind: 'datetime', date };
		}
		const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(label);
		if (dateMatch) {
			const date = new Date(
				Number(dateMatch[1]),
				Number(dateMatch[2]) - 1,
				Number(dateMatch[3])
			);
			if (!Number.isNaN(date.getTime())) return { kind: 'date', date };
		}
		if (/^\d{2}:\d{2}$/.test(label)) return { kind: 'time' };
		return null;
	}

	function pad(value: number): string {
		return String(value).padStart(2, '0');
	}

	function formatTimeAxis(date: Date): string {
		return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
	}

	function formatDayAxis(date: Date): string {
		return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
	}

	function formatMonthAxis(date: Date, withYear: boolean): string {
		return date.toLocaleDateString(
			undefined,
			withYear ? { month: 'short', year: 'numeric' } : { month: 'short' }
		);
	}

	function formatTooltipLabel(label: string): string {
		const parsed = parsePointDate(label);
		if (!parsed) return label;
		if (parsed.kind === 'datetime') {
			return parsed.date.toLocaleString(undefined, {
				year: 'numeric',
				month: 'short',
				day: 'numeric',
				hour: '2-digit',
				minute: '2-digit'
			});
		}
		if (parsed.kind === 'date') {
			return parsed.date.toLocaleDateString(undefined, {
				year: 'numeric',
				month: 'short',
				day: 'numeric'
			});
		}
		return label;
	}

	function pickEntryIndices(entries: number[], maxTicks: number): number[] {
		if (entries.length <= maxTicks) return entries;
		const picked: number[] = [];
		for (let step = 0; step < maxTicks; step += 1) {
			const pos = Math.round((step * (entries.length - 1)) / (maxTicks - 1));
			const value = entries[pos];
			if (value !== undefined && !picked.includes(value)) picked.push(value);
		}
		return picked;
	}

	let chartBodyEl: HTMLDivElement | undefined = $state();
	let chartTipEl: HTMLDivElement | undefined = $state();
	let activeIndex = $state<number | null>(null);
	let hoverLeft = $state(0);
	let hoverTop = $state(0);
	const TOOLTIP_EDGE = 8;

	const chart = $derived.by<ChartGeometry>(() => {
		if (points.length === 0) return { kind: 'empty' };

		const max = Math.max(1, ...points.map((point) => Math.max(0, point.value)));

		if (horizontal && type === 'bar') {
			const height = H_PAD_TOP + points.length * ROW_H + H_PAD_BOTTOM;
			const plotWidth = SVG_W - H_PAD_LEFT - H_PAD_RIGHT;
			const rows = points.map((point, index) => {
				const value = Math.max(0, point.value);
				const barW = value > 0 ? Math.max(2, (value / max) * plotWidth) : 0;
				const y = H_PAD_TOP + index * ROW_H + ROW_H / 2;
				return {
					label: point.label,
					short: truncateLabel(point.label, MAX_H_LABEL),
					value,
					y,
					barY: y - BAR_H / 2,
					barW,
					valueX: H_PAD_LEFT + barW + 6
				};
			});
			return { kind: 'horizontal', height, left: H_PAD_LEFT, rows };
		}

		const plotLeft = PAD_LEFT;
		const plotRight = SVG_W - PAD_RIGHT;
		const plotTop = PAD_TOP;
		const plotBottom = VERTICAL_H - PAD_BOTTOM;
		const plotWidth = plotRight - plotLeft;
		const plotHeight = plotBottom - plotTop;
		const count = points.length;

		const tickValues = max >= 2 ? [max, Math.round(max / 2), 0] : [max, 0];
		const uniqueTicks = [...new Set(tickValues)];
		const ticks = uniqueTicks.map((value) => ({
			value,
			y: plotTop + (1 - value / max) * plotHeight
		}));

		const plotPoints = points.map((point, index) => {
			const value = Math.max(0, point.value);
			const y = plotTop + (1 - value / max) * plotHeight;
			const centerX = plotLeft + ((index + 0.5) / count) * plotWidth;
			const lineX = count === 1 ? plotLeft + plotWidth / 2 : plotLeft + (index / (count - 1)) * plotWidth;
			const barW = Math.max(2, Math.min(24, (plotWidth / count) * 0.65));
			return {
				label: point.label,
				value,
				x: type === 'bar' ? centerX : lineX,
				y,
				barX: centerX - barW / 2,
				barW
			};
		});

		const linePath = plotPoints
			.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
			.join(' ');

		const parsedDates = points.map((point) => parsePointDate(point.label));
		const firstParsed = parsedDates[0];
		const lastParsed = parsedDates[count - 1];
		const firstDate = firstParsed && firstParsed.kind !== 'time' ? firstParsed.date : null;
		const lastDate = lastParsed && lastParsed.kind !== 'time' ? lastParsed.date : null;
		const xTicks: VerticalChart['xTicks'] = [];

		const addTick = (index: number, label: string) => {
			const point = plotPoints[index];
			if (!point) return;
			const anchor: 'start' | 'middle' | 'end' =
				index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle';
			xTicks.push({ label, x: point.x, anchor });
		};

		if (firstDate && lastDate) {
			const spanMs = lastDate.getTime() - firstDate.getTime();
			if (spanMs <= 2 * DAY_MS) {
				const tickIndices = new Set<number>();
				if (count <= 7) {
					for (let index = 0; index < count; index += 1) tickIndices.add(index);
				} else {
					for (let step = 0; step < 6; step += 1) {
						tickIndices.add(Math.round((step * (count - 1)) / 5));
					}
				}
				for (const index of tickIndices) {
					const parsed = parsedDates[index];
					const point = plotPoints[index];
					if (!point) continue;
					addTick(
						index,
						parsed && parsed.kind !== 'time' ? formatTimeAxis(parsed.date) : shortLabel(point.label)
					);
				}
			} else {
				const byDay = spanMs <= 60 * DAY_MS;
				const entries: number[] = [];
				let previousKey = '';
				for (let index = 0; index < count; index += 1) {
					const parsed = parsedDates[index];
					if (!parsed || parsed.kind === 'time') continue;
					const key = byDay
						? `${parsed.date.getFullYear()}-${parsed.date.getMonth()}-${parsed.date.getDate()}`
						: `${parsed.date.getFullYear()}-${parsed.date.getMonth()}`;
					if (key !== previousKey) {
						entries.push(index);
						previousKey = key;
					}
				}
				const multiYear = firstDate.getFullYear() !== lastDate.getFullYear();
				for (const index of pickEntryIndices(entries, 7)) {
					const parsed = parsedDates[index];
					if (!parsed || parsed.kind === 'time') continue;
					addTick(
						index,
						byDay ? formatDayAxis(parsed.date) : formatMonthAxis(parsed.date, multiYear)
					);
				}
			}
		} else {
			const tickIndices: number[] = [];
			if (count <= 7) {
				for (let index = 0; index < count; index += 1) tickIndices.push(index);
			} else {
				for (let step = 0; step < 6; step += 1) {
					const index = Math.round((step * (count - 1)) / 5);
					if (!tickIndices.includes(index)) tickIndices.push(index);
				}
			}
			for (const index of tickIndices) {
				const point = plotPoints[index];
				if (point) addTick(index, shortLabel(point.label));
			}
		}

		return {
			kind: 'vertical',
			height: VERTICAL_H,
			plotLeft,
			plotRight,
			plotTop,
			plotBottom,
			ticks,
			points: plotPoints,
			linePath,
			xTicks
		};
	});

	let tipBelow = $state(false);

	const activePoint = $derived.by(() => {
		if (chart.kind !== 'vertical' || activeIndex === null) return null;
		return chart.points[activeIndex] ?? null;
	});

	async function showTooltip(svg: SVGSVGElement, index: number) {
		const geometry = chart;
		if (geometry.kind !== 'vertical') return;
		const point = geometry.points[index];
		const body = chartBodyEl;
		if (!point || !body) return;
		activeIndex = index;
		const svgRect = svg.getBoundingClientRect();
		const bodyRect = body.getBoundingClientRect();
		const rawLeft = svgRect.left - bodyRect.left + (point.x / SVG_W) * svgRect.width;
		const rawTop = svgRect.top - bodyRect.top + (point.y / geometry.height) * svgRect.height;
		hoverLeft = rawLeft;
		hoverTop = rawTop;
		await tick();
		if (activeIndex !== index) return;
		const tip = chartTipEl;
		if (!tip) return;
		const half = tip.offsetWidth / 2;
		const maxLeft = Math.max(half + TOOLTIP_EDGE, body.clientWidth - half - TOOLTIP_EDGE);
		hoverLeft = Math.min(Math.max(rawLeft, half + TOOLTIP_EDGE), maxLeft);
		tipBelow = rawTop - tip.offsetHeight - TOOLTIP_EDGE < 0;
	}

	function handlePointerMove(event: PointerEvent) {
		if (chart.kind !== 'vertical') return;
		const svg = event.currentTarget;
		if (!(svg instanceof SVGSVGElement)) return;
		const rect = svg.getBoundingClientRect();
		if (rect.width <= 0) return;
		const svgX = ((event.clientX - rect.left) / rect.width) * SVG_W;
		let nearest = 0;
		let best = Number.POSITIVE_INFINITY;
		chart.points.forEach((point, index) => {
			const distance = Math.abs(point.x - svgX);
			if (distance < best) {
				best = distance;
				nearest = index;
			}
		});
		if (nearest === activeIndex) return;
		void showTooltip(svg, nearest);
	}

	function clearPointer() {
		activeIndex = null;
	}

	const ariaLabel = $derived.by(() => {
		if (points.length === 0) return `${title}. No data.`;
		const values = points.map((point) => point.value);
		const last = values[values.length - 1] ?? 0;
		const min = Math.min(...values);
		const max = Math.max(...values);
		const suffix = valueLabel ? ` ${valueLabel}` : '';
		return `${title}. ${points.length} points. Minimum ${formatNumber(min)}${suffix}, maximum ${formatNumber(max)}${suffix}, latest ${formatNumber(last)}${suffix}.`;
	});
</script>

<figure class="chart">
	<figcaption>{title}</figcaption>
	{#if chart.kind === 'empty'}
		<p class="chart-empty">No data for this range.</p>
	{:else if chart.kind === 'horizontal'}
		<div class="chart-scroll">
			<svg viewBox="0 0 {SVG_W} {chart.height}" role="img" aria-label={ariaLabel}>
				{#each chart.rows as row, index (index)}
					<g>
						<text class="axis-label" x={chart.left - 8} y={row.y} text-anchor="end" dominant-baseline="middle">
							<title>{row.label}</title>{row.short}
						</text>
						<rect class="bar" x={chart.left} y={row.barY} width={row.barW} height={BAR_H}>
							<title>{row.label}: {formatNumber(row.value)}</title>
						</rect>
						<text class="value-label" x={row.valueX} y={row.y} dominant-baseline="middle">
							{formatNumber(row.value)}
						</text>
					</g>
				{/each}
			</svg>
		</div>
	{:else}
		<div class="chart-body" bind:this={chartBodyEl}>
			<div class="chart-scroll">
				<svg
					viewBox="0 0 {SVG_W} {chart.height}"
					role="img"
					aria-label={ariaLabel}
					onpointermove={handlePointerMove}
					onpointerleave={clearPointer}
					onpointercancel={clearPointer}
				>
					{#each chart.ticks as tick (tick.value)}
						<line
							class="grid"
							x1={chart.plotLeft}
							x2={chart.plotRight}
							y1={tick.y}
							y2={tick.y}
						/>
						<text
							class="axis-label"
							x={chart.plotLeft - 8}
							y={tick.y}
							text-anchor="end"
							dominant-baseline="middle"
						>
							{formatNumber(tick.value)}
						</text>
					{/each}

					{#if type === 'bar'}
						{#each chart.points as point, index (index)}
							<rect
								class={`bar ${activeIndex === index ? 'is-active' : ''}`}
								x={point.barX}
								y={point.y}
								width={point.barW}
								height={Math.max(0, chart.plotBottom - point.y)}
							/>
						{/each}
					{:else}
						<path class="line" d={chart.linePath} />
						{#if chart.points.length <= 32}
							{#each chart.points as point, index (index)}
								<circle class="dot" cx={point.x} cy={point.y} r="2.5" />
							{/each}
						{/if}
					{/if}

					{#if activePoint && type !== 'bar'}
						<line
							class="hover-line"
							x1={activePoint.x}
							x2={activePoint.x}
							y1={chart.plotTop}
							y2={chart.plotBottom}
						/>
						<circle class="hover-dot" cx={activePoint.x} cy={activePoint.y} r="4" />
					{/if}

					{#each chart.xTicks as tick, index (index)}
						<text
							class="axis-label"
							x={tick.x}
							y={chart.height - 10}
							text-anchor={tick.anchor}
						>
							{tick.label}
						</text>
					{/each}
				</svg>
			</div>
			{#if activePoint}
				<div
					class={`chart-tip ${tipBelow ? 'is-below' : ''}`}
					bind:this={chartTipEl}
					aria-hidden="true"
					style={`left: ${hoverLeft}px; top: ${hoverTop}px`}
				>
					<span class="chart-tip-value">
						{formatNumber(activePoint.value)}{valueLabel ? ` ${valueLabel}` : ''}
					</span>
					<span class="chart-tip-label">{formatTooltipLabel(activePoint.label)}</span>
				</div>
			{/if}
		</div>
	{/if}
</figure>

<style lang="scss">
	.chart {
		margin: 0;
		min-width: 0;
	}

	figcaption {
		margin-bottom: var(--space-2);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		font-weight: var(--weight-medium);
	}

	.chart-scroll {
		overflow-x: auto;
		scrollbar-width: none;

		&::-webkit-scrollbar {
			display: none;
		}
	}

	.chart-body {
		position: relative;
	}

	svg {
		display: block;
		width: 100%;
		min-width: var(--size-chart-min-width);
		height: auto;
	}

	.axis-label {
		fill: var(--color-chart-axis);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
	}

	.value-label {
		fill: var(--color-text-muted);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.grid {
		stroke: var(--color-chart-grid);
		stroke-width: var(--border-width);
	}

	.bar {
		fill: var(--color-chart-bar);
		transition: fill var(--duration-fast) var(--ease-standard);

		&:hover,
		&.is-active {
			fill: var(--color-chart-line);
		}
	}

	.line {
		fill: none;
		stroke: var(--color-chart-line);
		stroke-width: var(--size-chart-stroke);
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.dot {
		fill: var(--color-chart-line);
	}

	.hover-line {
		stroke: var(--color-border-strong);
		stroke-width: var(--border-width);
		pointer-events: none;
	}

	.hover-dot {
		fill: var(--color-chart-line);
		stroke: var(--color-bg);
		stroke-width: var(--border-width);
		pointer-events: none;
	}

	.chart-tip {
		position: absolute;
		z-index: var(--z-raised);
		display: flex;
		flex-direction: column;
		padding: var(--space-1) var(--space-2);
		border: var(--border-width) solid var(--color-border-strong);
		border-radius: var(--radius-sm);
		background: var(--color-surface);
		line-height: var(--leading-snug);
		white-space: nowrap;
		pointer-events: none;
		transform: translate(-50%, calc(-100% - var(--space-2)));

		&.is-below {
			transform: translate(-50%, var(--space-2));
		}
	}

	.chart-tip-value {
		color: var(--color-text);
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
	}

	.chart-tip-label {
		color: var(--color-text-muted);
		font-size: var(--text-xs);
	}

	.chart-empty {
		margin: 0;
		color: var(--color-text-muted);
		font-size: var(--text-sm);
	}
</style>
