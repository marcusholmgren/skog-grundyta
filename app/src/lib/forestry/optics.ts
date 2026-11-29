/**
 * Relascope optics: pure, side-effect free math for the digital Bitterlich gauge.
 *
 * Conventions
 * -----------
 * - All on-screen sizes are CSS pixels.
 * - The persisted calibration value is the **lens FOV**: the horizontal field of
 *   view across the camera frame's *long* (landscape) axis. That is the number
 *   phone spec sheets quote (~65° for a typical main rear lens), and it stays the
 *   same when the device rotates or the browser chrome resizes the viewport.
 * - The **visible FOV** is the horizontal FOV across the part of the frame that
 *   is actually visible on screen after `object-fit: cover` cropping. That is the
 *   value the reticle math needs.
 * - All conversions go through tangent space (`tan(fov / 2)`), which is exact for
 *   a rectilinear (pinhole) lens: on-screen distance is proportional to tan(angle).
 */

import type { BafFactor } from '#lib/types.ts';

/** Typical horizontal FOV (long axis) of a smartphone main rear lens. */
export const DEFAULT_LENS_FOV_DEG = 65;
export const MIN_LENS_FOV_DEG = 45;
export const MAX_LENS_FOV_DEG = 90;

/** ISO 216 A4: 210 × 297 mm. Held portrait, the horizontal span is 210 mm. */
export const A4_PORTRAIT_WIDTH_MM = 210;
export const A4_PORTRAIT_HEIGHT_MM = 297;
export const CALIBRATION_DISTANCE_MM = 1000;

/** Frame aspect assumed when no live video is available (simulated mode / before metadata). */
const ASSUMED_FRAME_LONG_PX = 1920;
const ASSUMED_FRAME_SHORT_PX = 1080;

export interface Size {
	width: number;
	height: number;
}

/**
 * Everything needed to map lens angles to on-screen pixels.
 * `frame` is the intrinsic video size (`videoWidth` × `videoHeight`), `viewport`
 * is the element the video covers.
 */
export interface ViewGeometry {
	viewport: Size;
	frame: Size;
}

const DEG = Math.PI / 180;
const toRad = (deg: number): number => deg * DEG;
const toDeg = (rad: number): number => rad / DEG;

const isPositive = (n: number): boolean => Number.isFinite(n) && n > 0;

function assertPositive(name: string, value: number): void {
	if (!isPositive(value)) {
		throw new RangeError(`${name} must be a finite number > 0 (got ${value})`);
	}
}

function assertFov(name: string, deg: number): void {
	if (!Number.isFinite(deg) || deg <= 0 || deg >= 180) {
		throw new RangeError(`${name} must be in (0°, 180°) (got ${deg})`);
	}
}

export function clampLensFov(deg: number): number {
	if (!Number.isFinite(deg)) return DEFAULT_LENS_FOV_DEG;
	return Math.min(MAX_LENS_FOV_DEG, Math.max(MIN_LENS_FOV_DEG, deg));
}

// ---------------------------------------------------------------------------
// Relascope gap
// ---------------------------------------------------------------------------

/**
 * Half of the critical angle for a BAF `k` gauge.
 * A stem of diameter D at distance R is borderline when sin(α/2) = (D/2)/R = √k / 100.
 */
export function bafHalfAngleRad(baf: BafFactor): number {
	return Math.asin(Math.sqrt(baf) / 100);
}

/** Full critical angle in degrees (BAF 1 ≈ 1.1459°, BAF 2 ≈ 1.6206°). */
export function bafAngleDeg(baf: BafFactor): number {
	return toDeg(2 * bafHalfAngleRad(baf));
}

/** Width-to-distance ratio of the gauge: √k / 50 (BAF 1 → 1:50, BAF 2 → 1:35.36). */
export function bafWidthRatio(baf: BafFactor): number {
	return Math.sqrt(baf) / 50;
}

export interface GapPxInput {
	/** Width of the visible image on screen, CSS px. */
	viewportWidthPx: number;
	/** Horizontal FOV across exactly that visible width. */
	horizontalFovDeg: number;
	baf: BafFactor;
}

/**
 * Exact on-screen clear width between the two sight lines:
 *   gapPx = W · tan(asin(√k / 100)) / tan(FOVh / 2)
 */
export function gapPx({ viewportWidthPx, horizontalFovDeg, baf }: GapPxInput): number {
	assertPositive('viewportWidthPx', viewportWidthPx);
	assertFov('horizontalFovDeg', horizontalFovDeg);
	return (viewportWidthPx * Math.tan(bafHalfAngleRad(baf))) / Math.tan(toRad(horizontalFovDeg) / 2);
}

// ---------------------------------------------------------------------------
// A4 calibration
// ---------------------------------------------------------------------------

export interface FovFromA4Input {
	viewportWidthPx: number;
	/** On-screen width of a portrait A4 sheet held at `distanceMm`. */
	a4PortraitWidthPx: number;
	distanceMm?: number;
}

/**
 * Visible horizontal FOV solved from an A4 reference:
 *   tan(FOVh / 2) = (210 / d) · W / (2 · a4WidthPx)
 */
export function fovFromA4PortraitWidth({
	viewportWidthPx,
	a4PortraitWidthPx,
	distanceMm = CALIBRATION_DISTANCE_MM
}: FovFromA4Input): number {
	assertPositive('viewportWidthPx', viewportWidthPx);
	assertPositive('a4PortraitWidthPx', a4PortraitWidthPx);
	assertPositive('distanceMm', distanceMm);
	const tanHalf = ((A4_PORTRAIT_WIDTH_MM / distanceMm) * viewportWidthPx) / (2 * a4PortraitWidthPx);
	return toDeg(2 * Math.atan(tanHalf));
}

/** Inverse of {@link fovFromA4PortraitWidth}: expected on-screen A4 width for a visible FOV. */
export function a4PortraitWidthPxFromFov({
	viewportWidthPx,
	horizontalFovDeg,
	distanceMm = CALIBRATION_DISTANCE_MM
}: {
	viewportWidthPx: number;
	horizontalFovDeg: number;
	distanceMm?: number;
}): number {
	assertPositive('viewportWidthPx', viewportWidthPx);
	assertFov('horizontalFovDeg', horizontalFovDeg);
	assertPositive('distanceMm', distanceMm);
	return (
		((A4_PORTRAIT_WIDTH_MM / distanceMm) * viewportWidthPx) /
		(2 * Math.tan(toRad(horizontalFovDeg) / 2))
	);
}

// ---------------------------------------------------------------------------
// object-fit: cover cropping & orientation
// ---------------------------------------------------------------------------

/**
 * Use the real frame size when known, otherwise assume a 16:9 stream oriented
 * like the viewport (mobile browsers report portrait-rotated dimensions in portrait).
 */
export function resolveFrame(viewport: Size, frame: Size | null | undefined): Size {
	if (frame && isPositive(frame.width) && isPositive(frame.height)) return frame;
	const portrait = viewport.height >= viewport.width;
	return portrait
		? { width: ASSUMED_FRAME_SHORT_PX, height: ASSUMED_FRAME_LONG_PX }
		: { width: ASSUMED_FRAME_LONG_PX, height: ASSUMED_FRAME_SHORT_PX };
}

/**
 * Fraction of the frame's width that is visible under `object-fit: cover`.
 * 1 when the frame is cropped vertically (or not at all), < 1 when the frame is
 * relatively wider than the viewport and its sides are cut off.
 */
export function coverVisibleWidthFraction({ viewport, frame }: ViewGeometry): number {
	assertPositive('viewport.width', viewport.width);
	assertPositive('viewport.height', viewport.height);
	assertPositive('frame.width', frame.width);
	assertPositive('frame.height', frame.height);
	const scale = Math.max(viewport.width / frame.width, viewport.height / frame.height);
	return viewport.width / (frame.width * scale);
}

/** tan(half FOV) across the frame width, for a lens FOV quoted along the long axis. */
function frameWidthTanHalf(lensFovDeg: number, frame: Size): number {
	const longPx = Math.max(frame.width, frame.height);
	return Math.tan(toRad(lensFovDeg) / 2) * (frame.width / longPx);
}

/** Lens FOV (long axis) → horizontal FOV across the visible screen width. */
export function visibleHorizontalFovDeg(lensFovDeg: number, geometry: ViewGeometry): number {
	assertFov('lensFovDeg', lensFovDeg);
	const tanHalf =
		frameWidthTanHalf(lensFovDeg, geometry.frame) * coverVisibleWidthFraction(geometry);
	return toDeg(2 * Math.atan(tanHalf));
}

/** Horizontal FOV across the visible screen width → lens FOV (long axis). */
export function lensFovFromVisibleFovDeg(visibleFovDeg: number, geometry: ViewGeometry): number {
	assertFov('visibleFovDeg', visibleFovDeg);
	const { frame } = geometry;
	const longPx = Math.max(frame.width, frame.height);
	const tanHalfFrameWidth =
		Math.tan(toRad(visibleFovDeg) / 2) / coverVisibleWidthFraction(geometry);
	return toDeg(2 * Math.atan(tanHalfFrameWidth * (longPx / frame.width)));
}

// ---------------------------------------------------------------------------
// Composite helpers used by the UI
// ---------------------------------------------------------------------------

/** Reticle clear gap in CSS px for the current lens calibration and view geometry. */
export function reticleGapPx(lensFovDeg: number, geometry: ViewGeometry, baf: BafFactor): number {
	return gapPx({
		viewportWidthPx: geometry.viewport.width,
		horizontalFovDeg: visibleHorizontalFovDeg(lensFovDeg, geometry),
		baf
	});
}

/** Lens FOV implied by a portrait A4 sheet spanning `a4PortraitWidthPx` at 1.0 m. */
export function lensFovFromA4(a4PortraitWidthPx: number, geometry: ViewGeometry): number {
	const visible = fovFromA4PortraitWidth({
		viewportWidthPx: geometry.viewport.width,
		a4PortraitWidthPx
	});
	return lensFovFromVisibleFovDeg(visible, geometry);
}

/** On-screen A4 width (at 1.0 m) expected for a given lens FOV. */
export function a4PxFromLensFov(lensFovDeg: number, geometry: ViewGeometry): number {
	return a4PortraitWidthPxFromFov({
		viewportWidthPx: geometry.viewport.width,
		horizontalFovDeg: visibleHorizontalFovDeg(lensFovDeg, geometry)
	});
}
