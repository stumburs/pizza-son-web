import { ApiError, isAbortError } from './error';
import type { PlaceCanvasResponse } from './types';

export type HttpMethod = 'GET' | 'POST';

export interface RequestOptions {
	method?: HttpMethod;
	body?: unknown;
	authToken?: string;
	signal?: AbortSignal;
}

async function readError(response: Response): Promise<ApiError> {
	const text = await response.text().catch(() => '');
	let data: unknown = text;
	let message = text.trim();

	if (text) {
		try {
			const parsed: unknown = JSON.parse(text);
			data = parsed;
			if (parsed && typeof parsed === 'object') {
				const record = parsed as Record<string, unknown>;
				if (typeof record.message === 'string' && record.message.trim()) {
					message = record.message.trim();
				} else if (typeof record.error === 'string' && record.error.trim()) {
					message = record.error.trim();
				}
			}
		} catch {
			// Non-JSON error bodies, including plain text auth failures.
		}
	}

	if (!message) {
		message = response.statusText || `Request failed with status ${response.status}`;
	}
	return new ApiError(message, response.status, data);
}

export function isMockMode(): boolean {
	return __USE_MOCKS__;
}

export async function request<T>(
	method: HttpMethod,
	path: string,
	options: RequestOptions = {}
): Promise<T> {
	if (__USE_MOCKS__) {
		const { handleMockRequest } = await import('./mocks/index');
		return handleMockRequest<T>(method, path, options);
	}

	const headers = new Headers();
	if (options.authToken) {
		headers.set('X-Panel-Session', options.authToken);
	}

	let body: string | undefined;
	if (options.body !== undefined) {
		headers.set('Content-Type', 'application/json');
		body = JSON.stringify(options.body);
	}

	let response: Response;
	try {
		response = await fetch(path, {
			method,
			headers,
			body,
			credentials: 'same-origin',
			cache: method === 'GET' ? 'no-store' : 'default',
			signal: options.signal
		});
	} catch (error) {
		if (isAbortError(error)) throw error;
		throw new ApiError('Network error. Could not reach the API.', 0);
	}

	if (!response.ok) {
		throw await readError(response);
	}

	const text = await response.text();
	if (!text) return undefined as T;

	const contentType = response.headers.get('content-type') ?? '';
	if (contentType.includes('application/json')) {
		try {
			return JSON.parse(text) as T;
		} catch {
			throw new ApiError('The API returned invalid JSON.', response.status);
		}
	}

	// Some endpoints may respond with plain text on success.
	return text as T;
}

export function getJson<T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
	return request<T>('GET', path, options);
}

export function postJson<T>(path: string, body: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
	return request<T>('POST', path, { ...options, body });
}

export async function requestPlaceCanvas(): Promise<PlaceCanvasResponse> {
	if (__USE_MOCKS__) {
		const { mockPlaceCanvas } = await import('./mocks/index');
		return mockPlaceCanvas();
	}

	let response: Response;
	try {
		response = await fetch('/api/place/canvas.png', {
			cache: 'no-store',
			credentials: 'same-origin'
		});
	} catch (error) {
		if (isAbortError(error)) throw error;
		throw new ApiError('Network error. Could not load the canvas.', 0);
	}

	if (!response.ok) {
		throw await readError(response);
	}

	const blob = await response.blob();
	const revision = Number(response.headers.get('X-Place-Revision') ?? '0') || 0;
	return { blob, revision, etag: response.headers.get('ETag') };
}
