<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import Button from '#lib/components/Button.svelte';
	import ErrorMessage from '#lib/components/ErrorMessage.svelte';
	import Loading from '#lib/components/Loading.svelte';
	import { fetchPlaceCanvas, fetchPlaceMe, placePixel } from '#lib/api/endpoints';
	import { ApiError } from '#lib/api/error';
	import { subscribePlaceStream } from '#lib/api/streams';
	import type { PlaceMeResponse, PlacePixelEvent, PaletteColor } from '#lib/api/types';
	import {
		playPlaceBoardClickSound,
		playPlaceColorPickSound,
		playPlaceMenuCloseSound,
		playPlaceMenuOpenSound,
		playPlaceTileSound
	} from '#lib/utils/sounds';

	const W = 1000;
	const H = 1000;
	const MAX_ZOOM = 32;
	const MIN_ZOOM = 0.001;
	const LS_COLOR = 'place.color.v2';
	const CANVAS_BACKGROUND = '#ffffff';

	type StatusTone = '' | 'error' | 'success' | 'warning';
	type StreamState = 'open' | 'error' | 'connecting';

	interface Point {
		x: number;
		y: number;
	}

	type Gesture =
		| {
				kind: 'pan';
				id: number;
				startX: number;
				startY: number;
				startCenterX: number;
				startCenterY: number;
				moved: boolean;
		  }
		| {
				kind: 'pinch';
				startDistance: number;
				startZoom: number;
				anchorX: number;
				anchorY: number;
		  };

	function clamp(value: number, min: number, max: number): number {
		return value < min ? min : value > max ? max : value;
	}

	function verticalFitZoom(height: number): number {
		return clamp(height / H, MIN_ZOOM, MAX_ZOOM);
	}

	function formatClock(totalSeconds: number): string {
		const seconds = Math.max(0, Math.ceil(totalSeconds));
		const minutes = Math.floor(seconds / 60);
		const rest = seconds % 60;
		return `${minutes}:${String(rest).padStart(2, '0')}`;
	}

	function errorMessage(error: unknown, fallback: string): string {
		return error instanceof Error && error.message ? error.message : fallback;
	}

	function readCooldownBody(value: unknown): {
		message?: string;
		next_place_at_ms?: number;
		server_time_ms?: number;
	} {
		if (!value || typeof value !== 'object') return {};
		const record = value as Record<string, unknown>;
		const result: {
			message?: string;
			next_place_at_ms?: number;
			server_time_ms?: number;
		} = {};
		if (typeof record.message === 'string' && record.message.trim()) result.message = record.message;
		if (typeof record.next_place_at_ms === 'number') result.next_place_at_ms = record.next_place_at_ms;
		if (typeof record.server_time_ms === 'number') result.server_time_ms = record.server_time_ms;
		return result;
	}

	// ---------------------------------------------------------------- state

	let viewportEl: HTMLDivElement | undefined = $state();
	let canvasEl: HTMLCanvasElement | undefined = $state();

	let baseCanvas: HTMLCanvasElement | null = null;
	let baseCtx: CanvasRenderingContext2D | null = null;
	let displayCtx: CanvasRenderingContext2D | null = null;
	let baseVersion = $state(0);

	let palette = $state<PaletteColor[]>([]);
	let selectedColor = $state(27);
	let me = $state<PlaceMeResponse | null>(null);
	let loading = $state(true);
	let loadError = $state('');
	let loadToken = 0;

	let viewW = $state(1);
	let viewH = $state(1);
	let zoom = $state(MIN_ZOOM);
	let centerX = $state(W / 2);
	let centerY = $state(H / 2);
	let cameraInitialized = false;

	let toolbarOpen = $state(false);
	let placing = $state(false);
	let ready = $state(false);
	let snapshotLoading = $state(false);
	let snapshotError = $state('');
	let streamStatus = $state<StreamState>('connecting');
	let statusMessage = $state('');
	let statusTone = $state<StatusTone>('');
	let dragging = $state(false);

	let nowMs = $state(Date.now());
	let cooldownKnown = $state(false);
	let nextPlaceAt = $state(0);
	let cooldownMs = $state(60000);

	let snapshotGeneration = 0;
	let pending: PlacePixelEvent[] = [];
	let initialSnapshotStarted = false;
	let firstHello = true;
	let retryTimer: ReturnType<typeof setTimeout> | null = null;
	let cooldownTimer: ReturnType<typeof setInterval> | null = null;
	let unsubscribeStream: (() => void) | null = null;
	let cameraAnim: number | null = null;

	const pointers = new Map<number, Point>();
	let gesture: Gesture | null = null;

	// ---------------------------------------------------------------- derived

	const minZoom = $derived(Math.max(MIN_ZOOM, Math.min(viewW / W, viewH / H)));

	const selection = $derived({
		x: clamp(Math.floor(centerX), 0, W - 1),
		y: clamp(Math.floor(centerY), 0, H - 1)
	});

	const zoomLabel = $derived(`${(Math.round(zoom * 10) / 10).toFixed(1)}x`);
	const streamLabel = $derived(
		streamStatus === 'open'
			? 'connected'
			: streamStatus === 'connecting'
				? 'connecting'
				: 'reconnecting'
	);
	const cooldownRemaining = $derived(
		cooldownKnown && nextPlaceAt > nowMs ? nextPlaceAt - nowMs : 0
	);
	const cooldownText = $derived(
		cooldownRemaining > 0 ? formatClock(cooldownRemaining / 1000) : ''
	);
	const canConfirm = $derived(toolbarOpen && ready && !placing && cooldownRemaining === 0);

	const canvasTransform = $derived(
		`translate(${viewW / 2 - centerX * zoom}px, ${viewH / 2 - centerY * zoom}px) scale(${zoom})`
	);

	const outlineStyle = $derived.by(() => {
		if (!toolbarOpen) return 'display: none';
		const size = Math.max(zoom, 1);
		const offset = zoom < 1 ? (zoom - 1) / 2 : 0;
		const left = viewW / 2 + (selection.x - centerX) * zoom + offset;
		const top = viewH / 2 + (selection.y - centerY) * zoom + offset;
		return `left: ${left}px; top: ${top}px; width: ${size}px; height: ${size}px;`;
	});

	// ---------------------------------------------------------------- canvas drawing

	function drawVisible(open: boolean, x: number, y: number, hex: string | undefined) {
		const ctx = displayCtx;
		const base = baseCanvas;
		if (!ctx || !base) return;
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(base, 0, 0);
		if (open && hex) {
			ctx.fillStyle = hex;
			ctx.fillRect(x, y, 1, 1);
		}
	}

	function drawBaseEvent(event: PlacePixelEvent) {
		const ctx = baseCtx;
		if (!ctx) return;
		const color = palette[event.color];
		if (!color) return;
		if (event.x < 0 || event.x >= W || event.y < 0 || event.y >= H) return;
		ctx.fillStyle = color.hex;
		ctx.fillRect(event.x, event.y, 1, 1);
	}

	function applyPixel(event: PlacePixelEvent) {
		const color = palette[event.color];
		if (!color) return;
		if (event.x < 0 || event.x >= W || event.y < 0 || event.y >= H) return;
		drawBaseEvent(event);
		baseVersion += 1;
	}

	function handlePixelEvent(event: PlacePixelEvent) {
		if (!ready) {
			if (pending.length < 10000) pending.push(event);
			return;
		}
		applyPixel(event);
	}

	function closeBitmap(bitmap: CanvasImageSource) {
		if (typeof ImageBitmap !== 'undefined' && bitmap instanceof ImageBitmap) {
			bitmap.close();
		}
	}

	async function decodeImage(blob: Blob): Promise<CanvasImageSource> {
		if (typeof createImageBitmap === 'function') {
			return createImageBitmap(blob);
		}
		const url = URL.createObjectURL(blob);
		try {
			return await new Promise<HTMLImageElement>((resolve, reject) => {
				const image = new Image();
				image.onload = () => resolve(image);
				image.onerror = () => reject(new Error('Could not decode the canvas image.'));
				image.src = url;
			});
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	function clearRetryTimer() {
		if (retryTimer) {
			clearTimeout(retryTimer);
			retryTimer = null;
		}
	}

	function loadSnapshot() {
		clearRetryTimer();
		const generation = ++snapshotGeneration;
		ready = false;
		snapshotLoading = true;
		snapshotError = '';
		pending = [];

		fetchPlaceCanvas()
			.then(async (snapshot) => ({
				bitmap: await decodeImage(snapshot.blob),
				revision: snapshot.revision
			}))
			.then(({ bitmap, revision }) => {
				if (generation !== snapshotGeneration) {
					closeBitmap(bitmap);
					return;
				}
				const ctx = baseCtx;
				if (!ctx) {
					closeBitmap(bitmap);
					snapshotLoading = false;
					retryTimer = setTimeout(() => {
						retryTimer = null;
						loadSnapshot();
					}, 50);
					return;
				}
				ctx.imageSmoothingEnabled = false;
				ctx.fillStyle = CANVAS_BACKGROUND;
				ctx.fillRect(0, 0, W, H);
				ctx.drawImage(bitmap, 0, 0, W, H);
				closeBitmap(bitmap);

				const replay = pending
					.filter((event) => event.rev > revision)
					.sort((a, b) => a.rev - b.rev);
				pending = [];
				for (const event of replay) drawBaseEvent(event);

				baseVersion += 1;
				ready = true;
				snapshotLoading = false;
			})
			.catch((error: unknown) => {
				if (generation !== snapshotGeneration) return;
				ready = false;
				snapshotLoading = false;
				snapshotError = errorMessage(error, 'Could not load the canvas image.');
				retryTimer = setTimeout(() => {
					retryTimer = null;
					loadSnapshot();
				}, 2500);
			});
	}

	function ensureSnapshot() {
		if (initialSnapshotStarted) return;
		initialSnapshotStarted = true;
		loadSnapshot();
	}

	// ---------------------------------------------------------------- camera

	function setStatus(message: string, tone: StatusTone = '') {
		statusMessage = message;
		statusTone = tone;
	}

	function measureAndFit() {
		const el = viewportEl;
		if (!el) return;
		const nextW = Math.max(1, el.clientWidth);
		const nextH = Math.max(1, el.clientHeight);
		viewW = nextW;
		viewH = nextH;
		zoom = verticalFitZoom(nextH);
		centerX = W / 2;
		centerY = H / 2;
		cameraInitialized = true;
	}

	function handleResize() {
		const el = viewportEl;
		if (!el) return;
		const nextW = Math.max(1, el.clientWidth);
		const nextH = Math.max(1, el.clientHeight);
		if (cameraInitialized && nextW === viewW && nextH === viewH) return;
		const nextMin = Math.max(MIN_ZOOM, Math.min(nextW / W, nextH / H));
		const oldFit = verticalFitZoom(viewH);
		const nextFit = verticalFitZoom(nextH);
		const wasFit = !cameraInitialized || Math.abs(zoom - oldFit) < 0.001;
		viewW = nextW;
		viewH = nextH;
		if (wasFit) {
			zoom = nextFit;
			centerX = W / 2;
			centerY = H / 2;
		} else if (zoom < nextMin) {
			zoom = nextMin;
		}
		cameraInitialized = true;
	}

	function cancelCameraAnimation() {
		if (cameraAnim !== null) {
			cancelAnimationFrame(cameraAnim);
			cameraAnim = null;
		}
	}

	function animateCenterTo(x: number, y: number) {
		cancelCameraAnimation();
		const targetX = x + 0.5;
		const targetY = y + 0.5;
		const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
		if (reduced) {
			centerX = targetX;
			centerY = targetY;
			return;
		}
		const startX = centerX;
		const startY = centerY;
		const started = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - started) / 180);
			const eased = 1 - Math.pow(1 - t, 3);
			centerX = startX + (targetX - startX) * eased;
			centerY = startY + (targetY - startY) * eased;
			if (t < 1) {
				cameraAnim = requestAnimationFrame(step);
			} else {
				cameraAnim = null;
			}
		};
		cameraAnim = requestAnimationFrame(step);
	}

	function zoomAt(nextZoom: number, clientX: number, clientY: number) {
		const el = viewportEl;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		if (!rect.width || !rect.height) return;
		const cx = clientX - rect.left;
		const cy = clientY - rect.top;
		const clamped = clamp(nextZoom, minZoom, MAX_ZOOM);
		if (Math.abs(clamped - zoom) < 0.0001) return;

		const canvasX = centerX + (cx - viewW / 2) / zoom;
		const canvasY = centerY + (cy - viewH / 2) / zoom;
		zoom = clamped;
		centerX = canvasX - (cx - viewW / 2) / zoom;
		centerY = canvasY - (cy - viewH / 2) / zoom;
	}

	function zoomAtViewportCenter(nextZoom: number) {
		const el = viewportEl;
		if (!el) return;
		const rect = el.getBoundingClientRect();
		zoomAt(nextZoom, rect.left + viewW / 2, rect.top + viewH / 2);
	}

	function fitView() {
		cancelCameraAnimation();
		zoom = verticalFitZoom(viewH);
		centerX = W / 2;
		centerY = H / 2;
	}

	function screenToCanvas(clientX: number, clientY: number): Point | null {
		const el = viewportEl;
		if (!el) return null;
		const rect = el.getBoundingClientRect();
		if (!rect.width || !rect.height) return null;
		const x = centerX + (clientX - rect.left - viewW / 2) / zoom;
		const y = centerY + (clientY - rect.top - viewH / 2) / zoom;
		if (x < 0 || x >= W || y < 0 || y >= H) return null;
		return { x, y };
	}

	// ---------------------------------------------------------------- selection and placement

	function panelDuration(): number {
		const reduced =
			typeof window !== 'undefined' &&
			(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
		return reduced ? 0 : 220;
	}

	function panelIn(node: Element) {
		return fly(node, { y: 200, duration: panelDuration(), opacity: 1 });
	}

	function panelOut(node: Element) {
		if (node instanceof HTMLElement) node.style.pointerEvents = 'none';
		return fly(node, { y: 200, duration: panelDuration(), opacity: 1 });
	}

	function openToolbar() {
		if (toolbarOpen) return;
		toolbarOpen = true;
		playPlaceMenuOpenSound();
	}

	function closeToolbar(withSound = true) {
		if (!toolbarOpen) return;
		toolbarOpen = false;
		if (withSound) playPlaceMenuCloseSound();
	}

	function selectPixel(x: number, y: number) {
		if (placing) return;
		if (x < 0 || x >= W || y < 0 || y >= H) return;
		const wasOpen = toolbarOpen;
		openToolbar();
		if (wasOpen) playPlaceBoardClickSound();
		animateCenterTo(x, y);
	}

	function selectColor(index: number, persist: boolean) {
		if (!palette[index]) return;
		selectedColor = index;
		if (persist) {
			playPlaceColorPickSound();
			try {
				localStorage.setItem(LS_COLOR, String(index));
			} catch {
				// Color persistence is optional.
			}
		}
	}

	function restoreColor() {
		let stored: string | null = null;
		try {
			stored = localStorage.getItem(LS_COLOR);
		} catch {
			stored = null;
		}
		let index = stored === null ? 27 : Number.parseInt(stored, 10);
		if (!Number.isInteger(index) || !palette[index]) index = 27;
		if (!palette[index]) index = 0;
		if (palette[index]) selectColor(index, false);
	}

	function applyCooldown(nextAtMs: number | undefined, serverNowMs?: number) {
		cooldownKnown = true;
		if (!nextAtMs) {
			nextPlaceAt = 0;
			return;
		}
		const offset =
			typeof serverNowMs === 'number' && serverNowMs > 0 ? serverNowMs - Date.now() : 0;
		nextPlaceAt = nextAtMs - offset;
		nowMs = Date.now();
	}

	async function confirmPlacement() {
		if (placing) return;
		if (!ready) {
			setStatus('The canvas is still loading.', 'warning');
			return;
		}
		if (cooldownKnown && nextPlaceAt > Date.now()) return;

		const chosen = { x: selection.x, y: selection.y, color: selectedColor };
		const chosenName = palette[chosen.color]?.name ?? 'selected color';
		placing = true;
		try {
			const response = await placePixel(chosen);
			if (response.event) applyPixel(response.event);
			if (response.next_place_at_ms) {
				applyCooldown(response.next_place_at_ms, response.server_time_ms);
			}
			closeToolbar(false);
			playPlaceTileSound();
			setStatus(`Placed a pixel at (${chosen.x}, ${chosen.y}) in ${chosenName}.`, 'success');
		} catch (error) {
			if (error instanceof ApiError && error.status === 429) {
				const body = readCooldownBody(error.data);
				if (body.next_place_at_ms) {
					applyCooldown(body.next_place_at_ms, body.server_time_ms);
				}
				setStatus(body.message ?? 'Cooldown active. Wait before placing again.', 'warning');
			} else {
				setStatus(errorMessage(error, 'Could not place the pixel.'), 'error');
			}
		} finally {
			placing = false;
		}
	}

	// ---------------------------------------------------------------- stream and bootstrap

	function connectStream() {
		unsubscribeStream?.();
		unsubscribeStream = null;
		streamStatus = 'connecting';
		firstHello = true;
		unsubscribeStream = subscribePlaceStream(
			(message) => {
				if (message.type === 'hello') {
					applyCooldown(message.next_place_at_ms, message.server_time_ms);
					if (firstHello) {
						firstHello = false;
						ensureSnapshot();
					} else {
						loadSnapshot();
					}
					return;
				}
				handlePixelEvent(message.event);
				if (me && message.event.user === me.user.id) {
					// Keep other tabs of the same visitor in sync with the cooldown.
					applyCooldown(Date.now() + cooldownMs, Date.now());
				}
			},
			(status) => {
				streamStatus = status;
			}
		);
	}

	async function bootstrap() {
		const token = ++loadToken;
		loading = true;
		loadError = '';
		try {
			const data = await fetchPlaceMe();
			if (token !== loadToken) return;
			me = data;
			palette = data.palette;
			if (data.cooldown_ms > 0) cooldownMs = data.cooldown_ms;
			applyCooldown(data.next_place_at_ms, data.server_time_ms);
			restoreColor();
			loading = false;
			connectStream();
			ensureSnapshot();
		} catch (error) {
			if (token !== loadToken) return;
			loading = false;
			loadError = errorMessage(error, 'Could not load the canvas details.');
		}
	}

	// ---------------------------------------------------------------- pointer and keyboard input

	function startPinch(): Gesture {
		const points = Array.from(pointers.values()).slice(0, 2);
		const first = points[0];
		const second = points[1];
		const el = viewportEl;
		if (!first || !second || !el) {
			return {
				kind: 'pinch',
				startDistance: 1,
				startZoom: zoom,
				anchorX: centerX,
				anchorY: centerY
			};
		}
		const rect = el.getBoundingClientRect();
		const midX = (first.x + second.x) / 2 - rect.left;
		const midY = (first.y + second.y) / 2 - rect.top;
		return {
			kind: 'pinch',
			startDistance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y)),
			startZoom: zoom,
			anchorX: centerX + (midX - viewW / 2) / zoom,
			anchorY: centerY + (midY - viewH / 2) / zoom
		};
	}

	function updatePinch() {
		if (pointers.size < 2 || gesture?.kind !== 'pinch') return;
		const points = Array.from(pointers.values()).slice(0, 2);
		const first = points[0];
		const second = points[1];
		const el = viewportEl;
		if (!first || !second || !el) return;
		const rect = el.getBoundingClientRect();
		const distance = Math.max(1, Math.hypot(first.x - second.x, first.y - second.y));
		const midX = (first.x + second.x) / 2 - rect.left;
		const midY = (first.y + second.y) / 2 - rect.top;

		zoom = clamp(gesture.startZoom * (distance / gesture.startDistance), minZoom, MAX_ZOOM);
		centerX = gesture.anchorX - (midX - viewW / 2) / zoom;
		centerY = gesture.anchorY - (midY - viewH / 2) / zoom;
	}

	function onPointerDown(event: PointerEvent) {
		if (event.pointerType === 'mouse' && event.button !== 0) return;
		cancelCameraAnimation();
		const el = viewportEl;
		if (!el) return;
		try {
			el.setPointerCapture(event.pointerId);
		} catch {
			// Pointer capture is not available for every pointer type.
		}
		pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		dragging = true;

		if (pointers.size === 1) {
			gesture = {
				kind: 'pan',
				id: event.pointerId,
				startX: event.clientX,
				startY: event.clientY,
				startCenterX: centerX,
				startCenterY: centerY,
				moved: false
			};
		} else if (pointers.size === 2) {
			gesture = startPinch();
		}
	}

	function onPointerMove(event: PointerEvent) {
		if (pointers.has(event.pointerId)) {
			pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		}

		const current = gesture;
		if (!current) return;

		if (current.kind === 'pan' && event.pointerId === current.id) {
			const dx = event.clientX - current.startX;
			const dy = event.clientY - current.startY;
			if (!current.moved && Math.abs(dx) + Math.abs(dy) > 4) {
				current.moved = true;
			}
			if (current.moved) {
				centerX = current.startCenterX - dx / zoom;
				centerY = current.startCenterY - dy / zoom;
				if (event.cancelable) event.preventDefault();
			}
		} else if (current.kind === 'pinch') {
			if (event.cancelable) event.preventDefault();
			updatePinch();
		}
	}

	function onPointerUp(event: PointerEvent, cancelled: boolean) {
		const current = gesture;
		const wasPan = current?.kind === 'pan' && current.id === event.pointerId;
		const wasPanClick = wasPan && current?.kind === 'pan' && !current.moved && !cancelled;

		pointers.delete(event.pointerId);
		try {
			viewportEl?.releasePointerCapture(event.pointerId);
		} catch {
			// The pointer may no longer be captured.
		}

		if (wasPanClick && pointers.size === 0) {
			const point = screenToCanvas(event.clientX, event.clientY);
			if (point) selectPixel(Math.floor(point.x), Math.floor(point.y));
		}

		if (pointers.size === 1) {
			const remaining = pointers.entries().next().value;
			if (remaining) {
				gesture = {
					kind: 'pan',
					id: remaining[0],
					startX: remaining[1].x,
					startY: remaining[1].y,
					startCenterX: centerX,
					startCenterY: centerY,
					moved: true
				};
			}
		} else if (pointers.size === 0) {
			gesture = null;
			dragging = false;
		}
	}

	function onWheel(event: WheelEvent) {
		event.preventDefault();
		cancelCameraAnimation();
		let factor = Math.exp(-event.deltaY * 0.0015);
		factor = clamp(factor, 0.5, 2);
		zoomAt(zoom * factor, event.clientX, event.clientY);
	}

	function onViewportKeydown(event: KeyboardEvent) {
		const step = event.shiftKey ? 10 : 1;
		if (event.key === 'ArrowLeft') {
			centerX -= step;
		} else if (event.key === 'ArrowRight') {
			centerX += step;
		} else if (event.key === 'ArrowUp') {
			centerY -= step;
		} else if (event.key === 'ArrowDown') {
			centerY += step;
		} else if (event.key === '+' || event.key === '=') {
			zoomAtViewportCenter(zoom * 2);
		} else if (event.key === '-' || event.key === '_') {
			zoomAtViewportCenter(zoom / 2);
		} else if (event.key === '0') {
			fitView();
		} else {
			return;
		}
		cancelCameraAnimation();
		event.preventDefault();
	}

	function isInteractiveTarget(target: EventTarget | null): boolean {
		return (
			target instanceof Element &&
			Boolean(target.closest('button, a, input, select, textarea, summary, [role="button"]'))
		);
	}

	function onWindowKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			if (toolbarOpen) closeToolbar();
			return;
		}
		if (event.key === 'Enter' && toolbarOpen && !isInteractiveTarget(event.target)) {
			event.preventDefault();
			void confirmPlacement();
		}
	}

	// ---------------------------------------------------------------- lifecycle

	$effect(() => {
		void baseVersion;
		const open = toolbarOpen;
		const x = selection.x;
		const y = selection.y;
		const hex = palette[selectedColor]?.hex;
		drawVisible(open, x, y, hex);
	});

	onMount(() => {
		cooldownTimer = setInterval(() => {
			nowMs = Date.now();
		}, 250);

		window.addEventListener('keydown', onWindowKeydown);
		void bootstrap();

		return () => {
			loadToken += 1;
			snapshotGeneration += 1;
			clearRetryTimer();
			if (cooldownTimer) {
				clearInterval(cooldownTimer);
				cooldownTimer = null;
			}
			unsubscribeStream?.();
			unsubscribeStream = null;
			cancelCameraAnimation();
			window.removeEventListener('keydown', onWindowKeydown);
			pointers.clear();
			gesture = null;
		};
	});

	$effect(() => {
		const viewport = viewportEl;
		const canvas = canvasEl;
		if (!viewport || !canvas) return;

		baseCanvas = document.createElement('canvas');
		baseCanvas.width = W;
		baseCanvas.height = H;
		baseCtx = baseCanvas.getContext('2d', { alpha: false });
		if (baseCtx) {
			baseCtx.imageSmoothingEnabled = false;
			baseCtx.fillStyle = CANVAS_BACKGROUND;
			baseCtx.fillRect(0, 0, W, H);
		}
		displayCtx = canvas.getContext('2d', { alpha: false }) ?? null;
		untrack(() => {
			baseVersion += 1;
		});

		measureAndFit();

		let observer: ResizeObserver | null = null;
		if (typeof ResizeObserver !== 'undefined') {
			observer = new ResizeObserver(() => handleResize());
			observer.observe(viewport);
		}
		viewport.addEventListener('wheel', onWheel, { passive: false });

		return () => {
			observer?.disconnect();
			viewport.removeEventListener('wheel', onWheel);
		};
	});
</script>

{#if loading && !me}
	<Loading label="canvas details" />
{:else if loadError && !me}
	<ErrorMessage title="Could not load Place" message={loadError}>
		<Button variant="secondary" onclick={() => void bootstrap()}>Try again</Button>
	</ErrorMessage>
{:else}
	<div class="place-page">
		<div class="position-pill">({selection.x}, {selection.y}) {zoomLabel}</div>
		<span class="visually-hidden" role="status">Live updates {streamLabel}</span>

		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<div
			class={`stage ${dragging ? 'is-dragging' : ''}`}
			bind:this={viewportEl}
			role="application"
			tabindex="0"
			aria-label="Place canvas. Use arrow keys to move the selected pixel, plus and minus to zoom, 0 to fit, Enter to place, and Escape to cancel."
			onpointerdown={onPointerDown}
			onpointermove={onPointerMove}
			onpointerup={(event) => onPointerUp(event, false)}
			onpointercancel={(event) => onPointerUp(event, true)}
			onkeydown={onViewportKeydown}
		>
			<canvas
				class="stage-canvas"
				bind:this={canvasEl}
				width={W}
				height={H}
				aria-hidden="true"
				style={`width: ${W}px; height: ${H}px; transform: ${canvasTransform}; image-rendering: ${zoom < 1 ? 'auto' : 'pixelated'};`}
			></canvas>
			<div class="selection-outline" style={outlineStyle} aria-hidden="true"></div>
			{#if !ready}
				<div class="stage-message" role="status">
					{snapshotError ? 'Canvas image unavailable. Retrying...' : 'Loading canvas...'}
				</div>
			{/if}
		</div>

		<div class="bottom-controls">
			{#if statusMessage || cooldownText}
				<p class={`status ${statusTone ? `is-${statusTone}` : ''}`} role="status" aria-live="polite">
					{#if statusMessage}
						{statusMessage}
					{:else}
						Next pixel in {cooldownText}
					{/if}
				</p>
			{/if}

			<div class="bottom-slot">
				{#if toolbarOpen}
					<div
						class="tile-panel"
						role="group"
						aria-label="Place a tile"
						in:panelIn
						out:panelOut
					>
					{#if palette.length === 0}
						<p class="palette-empty">No palette colors are available.</p>
					{:else}
						<div
							class="palette"
							style={`--palette-count: ${palette.length}`}
							role="group"
							aria-label="Palette colors"
						>
							{#each palette as color, index (index)}
								<button
									type="button"
									class={`swatch ${index === selectedColor ? 'is-selected' : ''}`}
									style={`background-color: ${color.hex}`}
									aria-label={`${color.name} ${color.hex}`}
									aria-pressed={index === selectedColor}
									title={`${color.name} ${color.hex}`}
									onclick={() => selectColor(index, true)}
								></button>
							{/each}
						</div>
					{/if}
					<div class="tile-actions">
						<button
							type="button"
							class="circle-button"
							aria-label="Cancel placement"
							onclick={() => closeToolbar()}
							disabled={placing}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M6 6l12 12M18 6L6 18" />
							</svg>
						</button>
						<button
							type="button"
							class="circle-button is-confirm"
							aria-label="Confirm placement"
							onclick={() => void confirmPlacement()}
							disabled={!canConfirm}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<path d="M5 13l4 4L19 7" />
							</svg>
						</button>
					</div>
					</div>
				{:else}
					<button type="button" class="place-pill" onclick={openToolbar} disabled={!ready}>
						Place a tile
					</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style lang="scss">
	@use 'mixins' as m;

	:global(.site:has(.place-page)) {
		height: 100vh;
		height: 100dvh;
		overflow: hidden;
	}

	:global(.site:has(.place-page) .site-main) {
		flex: 1 1 auto;
		min-height: 0;
		padding-block: 0;
		overflow: hidden;
	}

	:global(.site:has(.place-page) .site-container) {
		width: 100%;
		height: 100%;
		max-width: none;
		padding-inline: 0;
	}

	:global(.site:has(.place-page) .site-footer) {
		display: none;
	}

	.place-page {
		position: relative;
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}

	.visually-hidden {
		@include m.visually-hidden;
	}

	.position-pill {
		position: absolute;
		top: var(--space-3);
		left: 50%;
		z-index: var(--z-overlay);
		padding: var(--space-1) var(--space-3);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--color-place-ui-bg);
		box-shadow: var(--shadow-pill);
		color: var(--color-place-ui-text);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
		font-variant-numeric: tabular-nums;
		line-height: var(--leading-snug);
		white-space: nowrap;
		pointer-events: none;
		transform: translateX(-50%);
	}

	.bottom-controls {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: var(--z-overlay);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-2);
		pointer-events: none;
	}

	.bottom-slot {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-items: end;
		justify-items: center;
		width: 100%;
	}

	.status {
		max-width: calc(100vw - var(--space-8));
		margin: 0 var(--space-4);
		padding: var(--space-1) var(--space-3);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--color-place-ui-bg);
		box-shadow: var(--shadow-pill);
		color: var(--color-place-ui-text);
		font-size: var(--text-xs);
		line-height: var(--leading-snug);
		text-align: center;
		pointer-events: none;
	}

	.place-pill {
		position: relative;
		z-index: 0;
		grid-area: 1 / 1;
		align-self: end;
		justify-self: center;
		margin-bottom: var(--size-place-button-bottom);
		padding: var(--size-place-button-padding-block) var(--space-6);
		border: 0;
		border-radius: var(--radius-pill);
		background: var(--color-place-ui-bg);
		box-shadow: var(--shadow-place-button);
		color: var(--color-place-ui-text);
		font-family: var(--font-sans);
		font-size: var(--text-button);
		font-weight: var(--weight-semibold);
		cursor: pointer;
		pointer-events: auto;
		transition:
			background-color var(--duration-fast) var(--ease-standard),
			transform var(--duration-fast) var(--ease-standard);

		&:hover:not(:disabled) {
			background: var(--color-place-ui-bg-hover);
			transform: translateY(-1px);
		}

		&:active:not(:disabled) {
			transform: translateY(1px);
		}

		&:disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}

		@include m.focus-ring;
	}

	.tile-panel {
		position: relative;
		z-index: 1;
		grid-area: 1 / 1;
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		width: 100%;
		padding: var(--space-3) var(--space-4);
		border: 0;
		background: var(--color-place-ui-bg);
		box-shadow: var(--shadow-panel);
		pointer-events: auto;
	}

	.palette-empty {
		margin: 0;
		color: var(--color-place-ui-text);
		font-size: var(--text-xs);
		text-align: center;
	}

	.palette {
		display: grid;
		grid-template-columns: repeat(var(--palette-count, 1), minmax(0, 1fr));
		gap: var(--size-place-palette-gap);
		width: 100%;
	}

	.swatch {
		width: 100%;
		min-width: 0;
		aspect-ratio: 1;
		padding: 0;
		border: 0;
		border-radius: 0;
		cursor: pointer;
		transition: transform var(--duration-fast) var(--ease-standard);

		@media (prefers-reduced-motion: reduce) {
			transition: none;
		}

		&.is-selected {
			border: var(--focus-ring-width) solid var(--color-place-ui-border);
			transform: scale(0.88);
		}

		@include m.focus-ring;
	}

	.tile-actions {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		width: 100%;
	}

	.circle-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--size-place-circle);
		height: var(--size-place-circle);
		padding: 0;
		border: 0;
		border-radius: var(--radius-circle);
		background: var(--color-place-ui-bg-gray);
		color: var(--color-place-ui-text);
		cursor: pointer;
		transition:
			background-color var(--duration-fast) var(--ease-standard),
			transform var(--duration-fast) var(--ease-standard);

		svg {
			display: block;
			width: var(--size-place-icon);
			height: var(--size-place-icon);
			fill: none;
			stroke: currentColor;
			stroke-width: var(--size-place-icon-stroke);
			stroke-linecap: round;
			stroke-linejoin: round;
		}

		&:hover:not(:disabled) {
			background: var(--color-place-ui-bg-gray-hover);
			transform: scale(1.08);
		}

		@media (prefers-reduced-motion: reduce) {
			&:hover:not(:disabled) {
				transform: none;
			}
		}

		&:disabled {
			opacity: 0.35;
			cursor: not-allowed;
		}

		&.is-confirm {
			background: var(--color-place-ui-border);
			color: var(--color-place-ui-bg);

			&:hover:not(:disabled) {
				background: var(--color-place-ui-text);
			}
		}

		@include m.focus-ring;
	}

	.stage {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--color-bg-subtle);
		touch-action: none;
		user-select: none;
		cursor: grab;
		outline: none;

		&.is-dragging {
			cursor: grabbing;
		}

		&:focus-visible {
			outline: var(--focus-ring-width) solid var(--color-accent);
			outline-offset: calc(var(--focus-ring-offset) * -1);
		}
	}

	.stage-canvas {
		position: absolute;
		top: 0;
		left: 0;
		max-width: none;
		transform-origin: 0 0;
		pointer-events: none;
	}

	.selection-outline {
		position: absolute;
		box-sizing: border-box;
		border: var(--size-place-outline) solid var(--color-accent);
		outline: var(--border-width) solid var(--color-bg);
		pointer-events: none;
		z-index: var(--z-raised);
	}

	.stage-message {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: var(--space-4);
		background: var(--color-bg-subtle);
		color: var(--color-text-muted);
		font-size: var(--text-sm);
		text-align: center;
		z-index: var(--z-raised);
	}
</style>
