import {
	CircularEma,
	SweepAccumulator,
	headingFromEuler,
	normalizeDeg,
	sweepProgress
} from './heading.ts';

export type CompassPermission = 'prompt' | 'granted' | 'denied' | 'unsupported';
export type HeadingSource = 'ios-compass' | 'absolute' | 'simulated';

/** Without a valid absolute reading within this window, fall back to simulation. */
const SENSOR_TIMEOUT_MS = 1500;

/** iOS Safari extensions, absent from lib.dom. */
interface WebkitOrientationEvent extends DeviceOrientationEvent {
	webkitCompassHeading?: number;
	webkitCompassAccuracy?: number;
}

type OrientationCtor = typeof DeviceOrientationEvent & {
	requestPermission?: () => Promise<'granted' | 'denied'>;
};

function getOrientationCtor(): OrientationCtor | null {
	if (typeof window === 'undefined' || typeof window.DeviceOrientationEvent === 'undefined') {
		return null;
	}
	return window.DeviceOrientationEvent;
}

function screenAngle(): number {
	return typeof screen !== 'undefined' ? (screen.orientation?.angle ?? 0) : 0;
}

const isNum = (v: number | null | undefined): v is number =>
	typeof v === 'number' && Number.isFinite(v);

/**
 * Compass heading + 360° sweep tracker.
 *
 * ```ts
 * const compass = new CompassSensor();
 * onMount(() => { compass.start(); return () => compass.destroy(); });
 * // iOS: <button onclick={() => compass.requestPermission()}>
 * ```
 *
 * Sources, in priority order:
 * 1. iOS `webkitCompassHeading` (true clockwise heading, tilt-compensated by iOS).
 * 2. `deviceorientationabsolute` (Chromium), heading from the rear-camera axis.
 * 3. `deviceorientation` with `absolute === true` (other Android browsers).
 */
export class CompassSensor {
	/** Smoothed heading in [0, 360), or `null` before the first reading. */
	heading = $state<number | null>(null);
	/** Heading where the current sweep began. */
	startHeading = $state<number | null>(null);
	/** Signed net rotation since `startHeading` (clockwise positive). */
	accumulatedSweepDeg = $state(0);
	sweepProgressDeg = $derived(sweepProgress(this.accumulatedSweepDeg));
	isSweepComplete = $derived(this.sweepProgressDeg >= 360);
	/** Latched true once 360° is reached in the current sweep; cleared only on reset. */
	hasCompletedSweep = $state(false);

	/** `'unsupported'` until `start()` has inspected the platform. */
	permissionState = $state<CompassPermission>('unsupported');
	isSimulated = $state(false);
	source = $state<HeadingSource | null>(null);

	#ema = new CircularEma(180);
	#sweep = new SweepAccumulator();
	#listening = false;
	#destroyed = false;
	#sawAbsoluteEvent = false;
	#watchdog: ReturnType<typeof setTimeout> | null = null;

	/** Inspect the platform and attach listeners where no permission is needed. Client-only. */
	start(): void {
		this.#destroyed = false;
		const ctor = getOrientationCtor();
		if (!ctor) {
			this.permissionState = 'unsupported';
			this.#enterSimulation();
			return;
		}
		if (typeof ctor.requestPermission === 'function') {
			// Feature presence alone does not mean iOS: recent Chromium also exposes
			// requestPermission() and resolves it without a gesture. iOS rejects it
			// outside a user gesture (unless already granted this session), and only
			// then do we need the "Aktivera kompass" button.
			this.permissionState = 'prompt';
			ctor.requestPermission().then(
				(result) => this.#onPermissionResult(result),
				() => {
					// Needs a user gesture — stay in 'prompt'.
				}
			);
			return;
		}
		this.permissionState = 'granted';
		this.#listen();
	}

	/**
	 * Must be called synchronously from a click/pointer handler on iOS — no `await`
	 * may precede the `requestPermission()` call or Safari rejects it.
	 */
	async requestPermission(): Promise<void> {
		const ctor = getOrientationCtor();
		if (!ctor) return;
		if (typeof ctor.requestPermission !== 'function') {
			this.permissionState = 'granted';
			this.#listen();
			return;
		}
		try {
			this.#onPermissionResult(await ctor.requestPermission());
		} catch {
			// Thrown when not called from a user gesture; stay in 'prompt' so the button remains.
		}
	}

	/** Lock the current heading as the new start and zero the sweep. */
	resetSweep(): void {
		this.hasCompletedSweep = false;
		this.#sweep.reset(this.heading);
		this.#syncSweep();
	}

	/** Drive the compass manually (desktop testing). Switches to simulated mode. */
	setSimulatedHeading(deg: number): void {
		if (!Number.isFinite(deg)) return;
		if (!this.isSimulated) {
			this.#enterSimulation(normalizeDeg(deg));
			return;
		}
		this.#apply(normalizeDeg(deg), 'simulated');
	}

	destroy(): void {
		this.#destroyed = true;
		this.#clearWatchdog();
		if (!this.#listening || typeof window === 'undefined') return;
		window.removeEventListener('deviceorientationabsolute', this.#onAbsolute);
		window.removeEventListener('deviceorientation', this.#onOrientation);
		this.#listening = false;
	}

	// -------------------------------------------------------------------------

	#onPermissionResult(result: 'granted' | 'denied'): void {
		if (this.#destroyed) return;
		if (result === 'granted') {
			this.permissionState = 'granted';
			this.#listen();
		} else {
			this.permissionState = 'denied';
			this.#enterSimulation();
		}
	}

	#listen(): void {
		if (this.#listening) return;
		this.#listening = true;
		if ('ondeviceorientationabsolute' in window) {
			window.addEventListener('deviceorientationabsolute', this.#onAbsolute);
		}
		window.addEventListener('deviceorientation', this.#onOrientation);

		this.#clearWatchdog();
		this.#watchdog = setTimeout(() => {
			this.#watchdog = null;
			if (this.heading === null) this.#enterSimulation();
		}, SENSOR_TIMEOUT_MS);
	}

	#onAbsolute = (event: Event): void => {
		const e = event as DeviceOrientationEvent;
		if (!isNum(e.alpha) || !isNum(e.beta) || !isNum(e.gamma)) return;
		this.#sawAbsoluteEvent = true;
		this.#ingest(headingFromEuler(e.alpha, e.beta, e.gamma, screenAngle()), 'absolute');
	};

	#onOrientation = (event: Event): void => {
		const e = event as WebkitOrientationEvent;
		if (isNum(e.webkitCompassHeading) && e.webkitCompassHeading >= 0) {
			// webkitCompassAccuracy < 0 means the magnetometer is uncalibrated.
			if (isNum(e.webkitCompassAccuracy) && e.webkitCompassAccuracy < 0) return;
			this.#ingest(e.webkitCompassHeading, 'ios-compass');
			return;
		}
		// Prefer the dedicated absolute stream when it exists.
		if (this.#sawAbsoluteEvent || !e.absolute) return;
		if (!isNum(e.alpha) || !isNum(e.beta) || !isNum(e.gamma)) return;
		this.#ingest(headingFromEuler(e.alpha, e.beta, e.gamma, screenAngle()), 'absolute');
	};

	#ingest(rawHeading: number, source: HeadingSource): void {
		this.#clearWatchdog();
		if (this.isSimulated) {
			// A real sensor woke up after the fallback kicked in: hand over and start fresh.
			this.isSimulated = false;
			this.hasCompletedSweep = false;
			this.#ema.reset();
			this.#sweep.reset(null);
		}
		this.#apply(this.#ema.push(rawHeading, performance.now()), source);
	}

	#apply(heading: number, source: HeadingSource): void {
		this.heading = heading;
		this.source = source;
		this.#sweep.update(heading);
		this.#syncSweep();
		if (sweepProgress(this.accumulatedSweepDeg) >= 360) {
			this.hasCompletedSweep = true;
		}
	}

	/** Switch to simulated mode; `seedDeg` becomes both the heading and the sweep start. */
	#enterSimulation(seedDeg = 0): void {
		this.#clearWatchdog();
		this.isSimulated = true;
		this.hasCompletedSweep = false;
		this.#ema.reset();
		this.#sweep.reset(null);
		this.#apply(seedDeg, 'simulated');
	}

	#syncSweep(): void {
		this.startHeading = this.#sweep.startHeading;
		this.accumulatedSweepDeg = this.#sweep.accumulatedDeg;
	}

	#clearWatchdog(): void {
		if (this.#watchdog) clearTimeout(this.#watchdog);
		this.#watchdog = null;
	}
}
