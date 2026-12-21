import type { CountMap, Emote, FirstPerson, GoldenzazabertEvent } from '../api/types';

export interface ChartPoint {
	label: string;
	value: number;
}

export interface RankedEntry {
	name: string;
	count: number;
}

export function sortCountMap(map: CountMap | null | undefined, limit?: number): RankedEntry[] {
	const entries = Object.entries(map ?? {})
		.map(([name, count]) => ({ name, count: Number(count) || 0 }))
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
	return typeof limit === 'number' ? entries.slice(0, limit) : entries;
}

export function fillHourlyTimeline(timeline: CountMap): Record<string, number> {
	const keys = Object.keys(timeline).sort();
	if (keys.length === 0) return {};
	const firstKey = keys[0];
	const lastKey = keys[keys.length - 1];
	if (!firstKey || !lastKey) return {};

	const start = parseHourKey(firstKey);
	const end = parseHourKey(lastKey);
	if (!start || !end) return { ...timeline };

	const result: Record<string, number> = {};
	const current = new Date(start);
	let guard = 0;
	while (current <= end && guard < 100000) {
		const key = hourKey(current);
		result[key] = Number(timeline[key]) || 0;
		current.setHours(current.getHours() + 1);
		guard += 1;
	}
	return result;
}

export function fillDailyTimeline(timeline: CountMap): Record<string, number> {
	const keys = Object.keys(timeline).sort();
	if (keys.length === 0) return {};
	const firstKey = keys[0];
	const lastKey = keys[keys.length - 1];
	if (!firstKey || !lastKey) return {};

	const start = parseDateKey(firstKey);
	const end = parseDateKey(lastKey);
	if (!start || !end) return { ...timeline };

	const result: Record<string, number> = {};
	const current = new Date(start);
	let guard = 0;
	while (current <= end && guard < 100000) {
		const key = formatDatePart(current);
		result[key] = Number(timeline[key]) || 0;
		current.setDate(current.getDate() + 1);
		guard += 1;
	}
	return result;
}

export function buildTimelineSeries(timeline: CountMap, cumulativeTotal?: number): ChartPoint[] {
	const filled = fillHourlyTimeline(timeline);
	const keys = Object.keys(filled).sort();
	if (typeof cumulativeTotal !== 'number') {
		return keys.map((key) => ({ label: key, value: filled[key] ?? 0 }));
	}
	const sum = Object.values(filled).reduce((total, value) => total + value, 0);
	let running = cumulativeTotal - sum;
	return keys.map((key) => {
		running += filled[key] ?? 0;
		return { label: key, value: running };
	});
}

export function buildDailySeries(timeline: CountMap): ChartPoint[] {
	const filled = fillDailyTimeline(timeline);
	return Object.keys(filled)
		.sort()
		.map((key) => ({ label: key, value: filled[key] ?? 0 }));
}

export function buildLast24Hours(timeline: CountMap, now = new Date()): ChartPoint[] {
	const result: ChartPoint[] = [];
	const base = new Date(now);
	base.setMinutes(0, 0, 0);
	for (let i = 23; i >= 0; i -= 1) {
		const d = new Date(base);
		d.setHours(base.getHours() - i);
		const key = hourKey(d);
		const hours = String(d.getHours()).padStart(2, '0');
		result.push({
			label: `${formatDatePart(d)} ${hours}:00`,
			value: Number(timeline[key]) || 0
		});
	}
	return result;
}

function parseHourKey(key: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(key);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const hour = Number(match[4]);
	const minute = Number(match[5]);
	if (!year || !month || !day) return null;
	return new Date(year, month - 1, day, hour, minute);
}

function parseDateKey(key: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
	if (!match) return null;
	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	if (!year || !month || !day) return null;
	return new Date(year, month - 1, day);
}

function hourKey(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return (
		date.getFullYear() +
		'-' +
		pad(date.getMonth() + 1) +
		'-' +
		pad(date.getDate()) +
		' ' +
		pad(date.getHours()) +
		':' +
		pad(date.getMinutes())
	);
}

function formatDatePart(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export interface FirstDiscoverEntry {
	bert: string;
	user: string;
	channel: string;
	timestamp: string;
}

function isFirstPerson(value: unknown): value is FirstPerson {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as FirstPerson).user === 'string' &&
		typeof (value as FirstPerson).timestamp === 'string'
	);
}

export function flattenFirstDiscover(
	data: Record<string, FirstPerson> | Record<string, Record<string, FirstPerson>> | null | undefined,
	channel?: string
): FirstDiscoverEntry[] {
	if (!data) return [];
	const entries: FirstDiscoverEntry[] = [];

	if (channel) {
		// Channel stats store a flat map of bert to first discoverer.
		for (const [key, value] of Object.entries(data)) {
			if (isFirstPerson(value)) {
				entries.push({ bert: key, user: value.user, channel, timestamp: value.timestamp });
				continue;
			}
			if (value && typeof value === 'object') {
				for (const [bert, info] of Object.entries(value)) {
					if (isFirstPerson(info)) {
						entries.push({ bert, user: info.user, channel: key, timestamp: info.timestamp });
					}
				}
			}
		}
	} else {
		for (const [channelName, berts] of Object.entries(data)) {
			if (!berts || typeof berts !== 'object' || isFirstPerson(berts)) continue;
			for (const [bert, info] of Object.entries(berts)) {
				if (isFirstPerson(info)) {
					entries.push({
						bert,
						user: info.user,
						channel: channelName,
						timestamp: info.timestamp
					});
				}
			}
		}
	}

	return entries.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export function sortGoldenzaza(events: GoldenzazabertEvent[] | null | undefined): GoldenzazabertEvent[] {
	return [...(events ?? [])].sort(
		(a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
	);
}

export function normalizeEmotes(emotes: Emote[]): Record<string, string> {
	const map: Record<string, string> = {};
	for (const emote of emotes) {
		if (emote && emote.name && emote.id) {
			map[emote.name.toLowerCase()] = emote.id;
		}
	}
	return map;
}

export function emoteIdsForBert(bertName: string, emoteMap: Record<string, string>): string[] {
	const key = bertName.toLowerCase();
	if (key === 'bigbert') {
		const first = emoteMap['bigbert1'];
		const second = emoteMap['bigbert2'];
		if (first && second) return [first, second];
	}
	const id = emoteMap[key];
	return id ? [id] : [];
}

export function emoteUrl(id: string): string {
	return `https://cdn.7tv.app/emote/${encodeURIComponent(id)}/2x.webp`;
}
