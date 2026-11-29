/**
 * Pure heading math for the compass / sweep tracker. No DOM access — unit tested.
 *
 * Conventions: headings are compass degrees, clockwise from true/magnetic North
 * (0 = N, 90 = E). W3C `alpha` is counter-clockwise, hence the sign flips below.
 */

const DEG = Math.PI / 180;

/** Wrap any angle into [0, 360). */
export function normalizeDeg(deg: number): number {
	const r = deg % 360;
	return r < 0 ? r + 360 : r === 0 ? 0 : r; // avoid -0
}

/** Shortest signed rotation from `fromDeg` to `toDeg`, in [-180, 180). Positive = clockwise. */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
	return normalizeDeg(toDeg - fromDeg + 180) - 180;
}

/** Integer heading for display: 0–359 (never 360). */
export function displayHeading(deg: number): number {
	return Math.round(normalizeDeg(deg)) % 360;
}

const CARDINALS_SV = ['N', 'NO', 'Ö', 'SO', 'S', 'SV', 'V', 'NV'] as const;
export type CardinalSv = (typeof CARDINALS_SV)[number];

/** Swedish 8-point compass rose (N, NO, Ö, SO, S, SV, V, NV). */
export function cardinalSv(deg: number): CardinalSv {
	return CARDINALS_SV[Math.round(normalizeDeg(deg) / 45) % 8];
}

/**
 * Exponential moving average on the unit circle. Averaging (cos θ, sin θ)
 * instead of θ means 359° → 1° moves 2° rather than swinging through 180°.
 *
 * Time-based: `alpha = 1 − exp(−dt / τ)`, so smoothing is the same whether the
 * sensor fires at 20 Hz or 120 Hz.
 */
export class CircularEma {
	#x = 0;
	#y = 0;
	#lastMs: number | null = null;
	readonly #tauMs: number;

	constructor(tauMs = 180) {
		this.#tauMs = tauMs;
	}

	/** Feed a raw heading sample; returns the smoothed heading in [0, 360). */
	push(deg: number, nowMs: number): number {
		const x = Math.cos(deg * DEG);
		const y = Math.sin(deg * DEG);
		if (this.#lastMs === null) {
			this.#x = x;
			this.#y = y;
		} else {
			// Clamp dt: a long gap (tab hidden) should snap rather than average with stale data.
			const dt = Math.min(1000, Math.max(0, nowMs - this.#lastMs));
			const alpha = 1 - Math.exp(-dt / this.#tauMs);
			this.#x += alpha * (x - this.#x);
			this.#y += alpha * (y - this.#y);
		}
		this.#lastMs = nowMs;
		return normalizeDeg(Math.atan2(this.#y, this.#x) / DEG);
	}

	reset(): void {
		this.#lastMs = null;
	}
}

/**
 * Below this horizontal component of the camera axis (sin of tilt from flat,
 * 0.5 ≈ 30°) the camera points mostly at the ground, so we use the device's
 * top edge as the heading instead.
 */
const CAMERA_AXIS_MIN_HORIZONTAL = 0.5;

/**
 * Compass heading from absolute W3C Euler angles (Z-X'-Y'', degrees).
 *
 * Instead of the naive `360 − alpha` (which only holds when the phone lies flat
 * and degenerates near beta ≈ 90° — gimbal lock), this builds the rotation
 * matrix and projects the **rear camera axis** (device −Z) onto the horizontal
 * plane. That is exactly the direction the relascope is aimed, and it is stable
 * for an upright phone held in front of the face. The matrix is continuous even
 * where the individual Euler angles jump, so gimbal lock does not matter.
 *
 * When the phone is closer to flat, falls back to the screen's "up" edge
 * (device +Y, rotated by the screen orientation angle). For a portrait pitch
 * both vectors project to the same direction, so the hand-over is seamless.
 */
export function headingFromEuler(
	alphaDeg: number,
	betaDeg: number,
	gammaDeg: number,
	screenAngleDeg = 0
): number {
	const a = alphaDeg * DEG;
	const b = betaDeg * DEG;
	const g = gammaDeg * DEG;
	const cA = Math.cos(a);
	const sA = Math.sin(a);
	const sB = Math.sin(b);
	const cG = Math.cos(g);
	const sG = Math.sin(g);

	// Device Z axis in Earth frame (x = East, y = North): third column of Rz·Rx·Ry.
	const zEast = cA * sG + sA * sB * cG;
	const zNorth = sA * sG - cA * sB * cG;
	// Rear camera looks along −Z.
	const camEast = -zEast;
	const camNorth = -zNorth;

	if (Math.hypot(camEast, camNorth) >= CAMERA_AXIS_MIN_HORIZONTAL) {
		return normalizeDeg(Math.atan2(camEast, camNorth) / DEG);
	}

	// Flat-ish: heading of the top edge = 360 − alpha, plus the screen rotation.
	return normalizeDeg(360 - alphaDeg + screenAngleDeg);
}

/**
 * Net signed sweep accumulator. Each update adds the shortest-angle delta
 * between consecutive headings, so crossing 359° → 0° adds +1°, and turning
 * back a little subtracts instead of jumping.
 */
export class SweepAccumulator {
	startHeading: number | null = null;
	accumulatedDeg = 0;
	#prev: number | null = null;

	update(heading: number): void {
		if (this.#prev === null) {
			this.startHeading = heading;
			this.accumulatedDeg = 0;
		} else {
			this.accumulatedDeg += shortestAngleDelta(this.#prev, heading);
		}
		this.#prev = heading;
	}

	/** Lock `heading` (or the next reading, if `null`) as the new start. */
	reset(heading: number | null): void {
		this.accumulatedDeg = 0;
		this.startHeading = heading;
		this.#prev = heading;
	}
}

/** Visual progress: |net rotation| clamped to [0, 360]. */
export function sweepProgress(accumulatedDeg: number): number {
	return Math.min(360, Math.max(0, Math.abs(accumulatedDeg)));
}
