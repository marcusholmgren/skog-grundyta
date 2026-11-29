import { DEFAULT_LENS_FOV_DEG, MAX_LENS_FOV_DEG, MIN_LENS_FOV_DEG } from './optics.ts';

const STORAGE_KEY = 'grundyta.calibration.v1';

export type CalibrationMethod = 'a4' | 'manual';

interface StoredCalibration {
	/** Lens FOV across the frame's long axis, degrees. */
	horizontalFovDeg: number;
	/** ISO-8601 timestamp of the last save; `null` = using the default. */
	calibratedAt: string | null;
	method: CalibrationMethod | null;
}

function parseStored(raw: string | null): StoredCalibration | null {
	if (!raw) return null;
	try {
		const data = JSON.parse(raw) as Partial<StoredCalibration>;
		const fov = data.horizontalFovDeg;
		if (typeof fov !== 'number' || !Number.isFinite(fov)) return null;
		if (fov < MIN_LENS_FOV_DEG || fov > MAX_LENS_FOV_DEG) return null;
		const calibratedAt =
			typeof data.calibratedAt === 'string' && !Number.isNaN(Date.parse(data.calibratedAt))
				? data.calibratedAt
				: null;
		const method = data.method === 'a4' || data.method === 'manual' ? data.method : null;
		return { horizontalFovDeg: fov, calibratedAt, method };
	} catch {
		return null;
	}
}

/**
 * Reactive, localStorage-backed lens calibration.
 * Call `load()` once on the client (after mount) — storage is not available during SSR.
 */
export class LensCalibration {
	horizontalFovDeg = $state(DEFAULT_LENS_FOV_DEG);
	calibratedAt = $state<string | null>(null);
	method = $state<CalibrationMethod | null>(null);

	isCalibrated = $derived(this.calibratedAt !== null);

	load(): void {
		let stored: StoredCalibration | null = null;
		try {
			stored = parseStored(localStorage.getItem(STORAGE_KEY));
		} catch {
			// Storage blocked (private mode, permissions) — keep defaults.
		}
		if (!stored || stored.calibratedAt === null) {
			this.#apply(DEFAULT_LENS_FOV_DEG, null, null);
		} else {
			this.#apply(stored.horizontalFovDeg, stored.calibratedAt, stored.method);
		}
	}

	save(horizontalFovDeg: number, method: CalibrationMethod): void {
		const fov = Math.min(MAX_LENS_FOV_DEG, Math.max(MIN_LENS_FOV_DEG, horizontalFovDeg));
		// Plain timestamp string, not reactive Date state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		this.#apply(fov, new Date().toISOString(), method);
		this.#persist();
	}

	reset(): void {
		this.#apply(DEFAULT_LENS_FOV_DEG, null, null);
		try {
			localStorage.removeItem(STORAGE_KEY);
		} catch {
			// ignore
		}
	}

	#apply(fov: number, calibratedAt: string | null, method: CalibrationMethod | null): void {
		this.horizontalFovDeg = fov;
		this.calibratedAt = calibratedAt;
		this.method = method;
	}

	#persist(): void {
		const payload: StoredCalibration = {
			horizontalFovDeg: this.horizontalFovDeg,
			calibratedAt: this.calibratedAt,
			method: this.method
		};
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Quota / blocked storage — calibration still applies for this session.
		}
	}
}
