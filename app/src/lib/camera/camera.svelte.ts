import type { Attachment } from 'svelte/attachments';
import type { Size } from '#lib/forestry/optics.ts';

export type CameraStatus = 'idle' | 'requesting' | 'live' | 'error' | 'simulated';

export type CameraErrorKind =
	'permission-denied' | 'not-found' | 'in-use' | 'unsupported' | 'ended' | 'unknown';

export interface CameraError {
	kind: CameraErrorKind;
	title: string;
	message: string;
}

const CONSTRAINTS: MediaStreamConstraints = {
	video: {
		facingMode: { ideal: 'environment' },
		width: { ideal: 1920 },
		height: { ideal: 1080 }
	},
	audio: false
};

const ERRORS: Record<CameraErrorKind, Omit<CameraError, 'kind'>> = {
	'permission-denied': {
		title: 'Kameraåtkomst nekad',
		message:
			'Tillåt kameran i webbläsarens webbplatsinställningar och försök igen. Relaskopet behöver bakre kameran.'
	},
	'not-found': {
		title: 'Ingen kamera hittades',
		message: 'Enheten saknar en tillgänglig kamera. På dator kan du testa i simulerat läge.'
	},
	'in-use': {
		title: 'Kameran är upptagen',
		message: 'En annan app eller flik använder kameran. Stäng den och försök igen.'
	},
	unsupported: {
		title: 'Kamera stöds inte här',
		message:
			'Kameran kräver en säker anslutning (HTTPS eller localhost) och en webbläsare med stöd för getUserMedia.'
	},
	ended: {
		title: 'Kameraflödet avbröts',
		message: 'Kameran kopplades från eller stängdes av systemet.'
	},
	unknown: {
		title: 'Kunde inte starta kameran',
		message: 'Ett oväntat fel uppstod när kameran skulle startas.'
	}
};

function makeError(kind: CameraErrorKind): CameraError {
	return { kind, ...ERRORS[kind] };
}

function classify(err: unknown): CameraErrorKind {
	const name = err instanceof DOMException || err instanceof Error ? err.name : '';
	switch (name) {
		case 'NotAllowedError':
		case 'PermissionDeniedError':
		case 'SecurityError':
			return 'permission-denied';
		case 'NotFoundError':
		case 'DevicesNotFoundError':
		case 'OverconstrainedError':
			return 'not-found';
		case 'NotReadableError':
		case 'TrackStartError':
		case 'AbortError':
			return 'in-use';
		case 'TypeError':
			return 'unsupported';
		default:
			return 'unknown';
	}
}

/**
 * Rear-camera feed as a reactive service.
 *
 * ```svelte
 * const camera = new CameraFeed();
 * onMount(() => { camera.start(); return () => camera.stop(); });
 * <video {@attach camera.attach} autoplay playsinline muted></video>
 * ```
 */
export class CameraFeed {
	status = $state<CameraStatus>('idle');
	error = $state<CameraError | null>(null);
	stream = $state.raw<MediaStream | null>(null);
	/** Intrinsic frame size (`videoWidth` × `videoHeight`); `null` until metadata loads. */
	frameSize = $state.raw<Size | null>(null);

	isLive = $derived(this.status === 'live');

	/** Incremented on every start/stop so stale getUserMedia results are discarded. */
	#generation = 0;
	#listeningVisibility = false;
	#videoEl: HTMLVideoElement | null = null;

	async start(): Promise<void> {
		const generation = ++this.#generation;
		this.#releaseStream();
		this.error = null;
		this.status = 'requesting';

		if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
			this.#fail(makeError('unsupported'));
			return;
		}

		try {
			const stream = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
			if (generation !== this.#generation) {
				// stop() or another start() happened while the prompt was open.
				stream.getTracks().forEach((t) => t.stop());
				return;
			}
			for (const track of stream.getVideoTracks()) {
				track.addEventListener('ended', () => {
					if (generation === this.#generation && this.status === 'live') {
						this.#releaseStream();
						this.#fail(makeError('ended'));
					}
				});
			}
			this.stream = stream;
			this.status = 'live';
			this.#listenVisibility();
		} catch (err) {
			if (generation !== this.#generation) return;
			this.#fail(makeError(classify(err)));
		}
	}

	/** Continue without a camera (desktop testing): the UI shows the static forest backdrop. */
	simulate(): void {
		this.#generation++;
		this.#unlistenVisibility();
		this.#releaseStream();
		this.error = null;
		this.status = 'simulated';
	}

	/** Stop all tracks. Safe to call repeatedly; used on unmount. */
	stop(): void {
		this.#generation++;
		this.#unlistenVisibility();
		this.#releaseStream();
		this.status = 'idle';
	}

	/** Svelte attachment: binds the stream to a `<video>` and tracks its frame size. */
	attach: Attachment<HTMLVideoElement> = (video) => {
		const stream = this.stream;
		this.#videoEl = video;
		const updateSize = () => {
			this.frameSize =
				video.videoWidth > 0 && video.videoHeight > 0
					? { width: video.videoWidth, height: video.videoHeight }
					: null;
		};

		video.srcObject = stream;
		if (stream) {
			video.play().catch(() => {
				// Autoplay is allowed for muted inline video; ignore transient play() aborts.
			});
		}

		video.addEventListener('loadedmetadata', updateSize);
		// Fires when the stream's dimensions change, e.g. on device rotation.
		video.addEventListener('resize', updateSize);
		updateSize();

		return () => {
			if (this.#videoEl === video) this.#videoEl = null;
			video.removeEventListener('loadedmetadata', updateSize);
			video.removeEventListener('resize', updateSize);
			video.srcObject = null;
		};
	};

	#listenVisibility(): void {
		if (this.#listeningVisibility || typeof document === 'undefined') return;
		this.#listeningVisibility = true;
		document.addEventListener('visibilitychange', this.#onVisibilityChange);
	}

	#unlistenVisibility(): void {
		if (!this.#listeningVisibility || typeof document === 'undefined') return;
		this.#listeningVisibility = false;
		document.removeEventListener('visibilitychange', this.#onVisibilityChange);
	}

	#onVisibilityChange = (): void => {
		if (document.visibilityState !== 'visible' || this.status !== 'live') return;
		const tracks = this.stream?.getVideoTracks() ?? [];
		if (tracks.length === 0 || tracks.some((t) => t.readyState !== 'live')) {
			void this.start();
			return;
		}
		if (this.#videoEl?.paused) {
			this.#videoEl.play().catch(() => {
				// Ignore transient play() aborts.
			});
		}
	};

	#fail(error: CameraError): void {
		this.#unlistenVisibility();
		this.error = error;
		this.status = 'error';
	}

	#releaseStream(): void {
		this.stream?.getTracks().forEach((t) => t.stop());
		this.stream = null;
		this.frameSize = null;
	}
}
