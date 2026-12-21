const numberFormat = new Intl.NumberFormat('en-US');

export function formatNumber(value: number | null | undefined): string {
	const n = Number(value);
	if (!Number.isFinite(n)) return '0';
	return numberFormat.format(n);
}

export function formatHours(seconds: number): string {
	const hours = (Number(seconds) || 0) / 3600;
	if (hours >= 100) return `${formatNumber(Math.round(hours))} h`;
	return `${hours.toFixed(1)} h`;
}

export function formatUptime(seconds: number): string {
	const total = Math.max(0, Number(seconds) || 0);
	const days = Math.floor(total / 86400);
	const hours = Math.floor((total % 86400) / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	if (days > 0) return `${days}d ${hours}h`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
}

export function formatDate(iso: string | null | undefined): string {
	if (!iso) return '-';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime()) || date.getFullYear() <= 1) return '-';
	return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
	if (!iso) return '-';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime()) || date.getFullYear() <= 1) return '-';
	return date.toLocaleString(undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
}

export function formatTime(iso: string | null | undefined): string {
	if (!iso) return '-';
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return '-';
	return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatClock(totalSeconds: number): string {
	const clamped = Math.max(0, Math.ceil(totalSeconds));
	const minutes = Math.floor(clamped / 60);
	const seconds = clamped % 60;
	return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatDateKey(date = new Date()): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function formatDateKeyLabel(key: string): string {
	const parts = key.split('-').map(Number);
	const year = parts[0];
	const month = parts[1];
	const day = parts[2];
	if (!year || !month || !day) return key;
	return new Date(year, month - 1, day).toLocaleDateString(undefined, {
		month: 'short',
		day: 'numeric',
		year: 'numeric'
	});
}

export function formatLocalInputValue(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return (
		date.getFullYear() +
		'-' +
		pad(date.getMonth() + 1) +
		'-' +
		pad(date.getDate()) +
		'T' +
		pad(date.getHours()) +
		':' +
		pad(date.getMinutes())
	);
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
	return count === 1 ? singular : plural;
}
