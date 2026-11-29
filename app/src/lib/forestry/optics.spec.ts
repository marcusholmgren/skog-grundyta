import { describe, expect, it } from 'vitest';
import {
	a4PortraitWidthPxFromFov,
	a4PxFromLensFov,
	bafAngleDeg,
	bafWidthRatio,
	coverVisibleWidthFraction,
	fovFromA4PortraitWidth,
	gapPx,
	lensFovFromA4,
	lensFovFromVisibleFovDeg,
	resolveFrame,
	reticleGapPx,
	visibleHorizontalFovDeg,
	type ViewGeometry
} from './optics.ts';

const phonePortrait: ViewGeometry = {
	viewport: { width: 390, height: 844 },
	frame: { width: 1080, height: 1920 }
};

describe('BAF constants', () => {
	it('matches the textbook ratios and angles', () => {
		expect(bafWidthRatio(1)).toBeCloseTo(0.02, 10);
		expect(bafWidthRatio(2)).toBeCloseTo(0.028284, 6);
		expect(bafAngleDeg(1)).toBeCloseTo(1.1459, 4);
		expect(bafAngleDeg(2)).toBeCloseTo(1.6206, 4);
	});
});

describe('gapPx', () => {
	it('equals W · tan(asin(√k/100)) / tan(FOV/2)', () => {
		const expected = (1000 * Math.tan(Math.asin(0.01))) / Math.tan((60 * Math.PI) / 360);
		expect(gapPx({ viewportWidthPx: 1000, horizontalFovDeg: 60, baf: 1 })).toBeCloseTo(
			expected,
			10
		);
	});

	it('is close to the small-angle approximation', () => {
		const approx = (1000 * (Math.SQRT2 / 50)) / (2 * Math.tan((60 * Math.PI) / 360));
		expect(gapPx({ viewportWidthPx: 1000, horizontalFovDeg: 60, baf: 2 })).toBeCloseTo(approx, 2);
	});

	it('scales BAF 2 by √2 relative to BAF 1 (within asin non-linearity)', () => {
		const g1 = gapPx({ viewportWidthPx: 400, horizontalFovDeg: 40, baf: 1 });
		const g2 = gapPx({ viewportWidthPx: 400, horizontalFovDeg: 40, baf: 2 });
		expect(g2 / g1).toBeCloseTo(Math.SQRT2, 3);
	});

	it('rejects invalid input', () => {
		expect(() => gapPx({ viewportWidthPx: 0, horizontalFovDeg: 60, baf: 1 })).toThrow(RangeError);
		expect(() => gapPx({ viewportWidthPx: 100, horizontalFovDeg: 180, baf: 1 })).toThrow(
			RangeError
		);
	});
});

describe('A4 calibration', () => {
	it('solves tan(FOV/2) = 0.210 · W / (2 · a4Px)', () => {
		const fov = fovFromA4PortraitWidth({
			viewportWidthPx: 400,
			a4PortraitWidthPx: 150
		});
		expect(Math.tan((fov * Math.PI) / 360)).toBeCloseTo((0.21 * 400) / 300, 10);
	});

	it('A4 spanning the whole width at 1 m ⇒ ≈ 11.99° FOV', () => {
		expect(fovFromA4PortraitWidth({ viewportWidthPx: 500, a4PortraitWidthPx: 500 })).toBeCloseTo(
			11.99,
			2
		);
	});

	it('round-trips with its inverse', () => {
		const a4 = a4PortraitWidthPxFromFov({
			viewportWidthPx: 390,
			horizontalFovDeg: 33.3
		});
		expect(fovFromA4PortraitWidth({ viewportWidthPx: 390, a4PortraitWidthPx: a4 })).toBeCloseTo(
			33.3,
			10
		);
	});
});

describe('object-fit: cover', () => {
	it('crops the sides when the frame is wider than the viewport', () => {
		// 844 px tall viewport → frame scaled to 474.75 px wide, 390 visible
		expect(coverVisibleWidthFraction(phonePortrait)).toBeCloseTo(390 / 474.75, 10);
	});

	it('does not crop horizontally when the frame is narrower', () => {
		expect(
			coverVisibleWidthFraction({
				viewport: { width: 400, height: 400 },
				frame: { width: 1080, height: 1920 }
			})
		).toBe(1);
	});

	it('uses the short-axis FOV for portrait frames', () => {
		const noCrop: ViewGeometry = {
			viewport: { width: 1080, height: 1920 },
			frame: { width: 1080, height: 1920 }
		};
		const expected =
			(2 * Math.atan(Math.tan((65 * Math.PI) / 360) * (1080 / 1920)) * 180) / Math.PI;
		expect(visibleHorizontalFovDeg(65, noCrop)).toBeCloseTo(expected, 10);
	});

	it('lens ↔ visible FOV round-trips', () => {
		const visible = visibleHorizontalFovDeg(65, phonePortrait);
		expect(lensFovFromVisibleFovDeg(visible, phonePortrait)).toBeCloseTo(65, 10);
	});

	it('lens FOV is orientation independent', () => {
		const landscape: ViewGeometry = {
			viewport: { width: 844, height: 390 },
			frame: { width: 1920, height: 1080 }
		};
		const a4Portrait = a4PxFromLensFov(65, phonePortrait);
		const a4Landscape = a4PxFromLensFov(65, landscape);
		expect(lensFovFromA4(a4Portrait, phonePortrait)).toBeCloseTo(65, 10);
		expect(lensFovFromA4(a4Landscape, landscape)).toBeCloseTo(65, 10);
		// Same physical scale on screen: px per radian depends only on the scaled frame.
		expect(a4Portrait).toBeCloseTo(a4Landscape, 6);
	});
});

describe('resolveFrame', () => {
	it('assumes a 16:9 frame oriented like the viewport', () => {
		expect(resolveFrame({ width: 390, height: 844 }, null)).toEqual({
			width: 1080,
			height: 1920
		});
		expect(resolveFrame({ width: 844, height: 390 }, { width: 0, height: 0 })).toEqual({
			width: 1920,
			height: 1080
		});
	});
});

describe('reticleGapPx', () => {
	it('a typical phone in portrait gets a ~13 px BAF 1 gap at 65°', () => {
		const g1 = reticleGapPx(65, phonePortrait, 1);
		expect(g1).toBeGreaterThan(12);
		expect(g1).toBeLessThan(14);
		// Gap / A4 width must equal the ratio of their angular tangents.
		const a4 = a4PxFromLensFov(65, phonePortrait);
		expect(g1 / a4).toBeCloseTo((2 * Math.tan(Math.asin(0.01))) / 0.21, 10);
	});
});
