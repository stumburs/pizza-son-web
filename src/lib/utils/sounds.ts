interface Tone {
	frequency: number;
	duration: number;
	offset?: number;
	endFrequency?: number;
	type?: OscillatorType;
	gain?: number;
}

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	const Ctor =
		window.AudioContext ??
		(window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
	if (!Ctor) return null;
	if (!audioContext) audioContext = new Ctor();
	return audioContext;
}

function playTones(tones: Tone[]) {
	const context = getAudioContext();
	if (!context) return;

	const start = () => {
		const now = context.currentTime;
		for (const tone of tones) {
			const offset = tone.offset ?? 0;
			const toneStart = now + offset;
			const toneEnd = toneStart + tone.duration;
			const oscillator = context.createOscillator();
			const gain = context.createGain();
			oscillator.type = tone.type ?? 'sine';
			oscillator.frequency.setValueAtTime(tone.frequency, toneStart);
			if (tone.endFrequency) {
				oscillator.frequency.exponentialRampToValueAtTime(tone.endFrequency, toneEnd);
			}
			gain.gain.setValueAtTime(0.0001, toneStart);
			gain.gain.exponentialRampToValueAtTime(tone.gain ?? 0.05, toneStart + 0.012);
			gain.gain.exponentialRampToValueAtTime(0.0001, toneEnd);
			oscillator.connect(gain);
			gain.connect(context.destination);
			oscillator.start(toneStart);
			oscillator.stop(toneEnd + 0.02);
		}
	};

	if (context.state === 'suspended') {
		void context.resume().then(start).catch(() => {});
	} else {
		start();
	}
}

export function playPlaceMenuOpenSound() {
	playTones([
		{ frequency: 440, duration: 0.07, type: 'sine', gain: 0.045 },
		{ frequency: 660, duration: 0.08, offset: 0.06, type: 'sine', gain: 0.045 }
	]);
}

export function playPlaceBoardClickSound() {
	playTones([
		{ frequency: 620, endFrequency: 480, duration: 0.055, type: 'triangle', gain: 0.04 }
	]);
}

export function playPlaceMenuCloseSound() {
	playTones([
		{ frequency: 660, duration: 0.07, type: 'sine', gain: 0.045 },
		{ frequency: 440, duration: 0.08, offset: 0.06, type: 'sine', gain: 0.045 }
	]);
}

export function playPlaceColorPickSound() {
	playTones([
		{ frequency: 880, endFrequency: 1040, duration: 0.055, type: 'triangle', gain: 0.04 }
	]);
}

export function playPlaceTileSound() {
	playTones([
		{ frequency: 190, endFrequency: 95, duration: 0.15, type: 'sine', gain: 0.07 },
		{ frequency: 760, duration: 0.045, type: 'triangle', gain: 0.04 }
	]);
}
