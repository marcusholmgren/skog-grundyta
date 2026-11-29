import { describe, expect, it } from 'vitest';
import {
	CircularEma,
	SweepAccumulator,
	cardinalSv,
	displayHeading,
	headingFromEuler,
	normalizeDeg,
	shortestAngleDelta,
	sweepProgress
} from './heading.ts';

describe('angle helpers', () => {
	it('normalizes into [0, 360)', () => {
		expect(normalizeDeg(370)).toBe(10);
		expect(normalizeDeg(-10)).toBe(350);
		expect(normalizeDeg(360)).toBe(0);
		expect(Object.is(normalizeDeg(-360), 0)).toBe(true);
	});

	it('takes the shortest signed path across north', () => {
		expect(shortestAngleDelta(350, 10)).toBe(20);
		expect(shortestAngleDelta(10, 350)).toBe(-20);
		expect(shortestAngleDelta(90, 100)).toBe(10);
	});

	it('displays 359.6° as 0°, never 360', () => {
		expect(displayHeading(359.6)).toBe(0);
		expect(displayHeading(359.4)).toBe(359);
	});

	it('maps Swedish cardinals', () => {
		expect([0, 45, 90, 135, 180, 225, 270, 315, 350].map(cardinalSv)).toEqual([
			'N',
			'NO',
			'Ö',
			'SO',
			'S',
			'SV',
			'V',
			'NV',
			'N'
		]);
	});
});

describe('CircularEma', () => {
	it('starts at the first sample', () => {
		expect(new CircularEma().push(123, 0)).toBeCloseTo(123, 10);
	});

	it('does not swing through 180° when crossing north', () => {
		const ema = new CircularEma(100);
		ema.push(358, 0);
		const out = ema.push(2, 50);
		// Somewhere between 358 and 2 going through 0, never near 180.
		expect(Math.abs(shortestAngleDelta(0, out))).toBeLessThan(2.1);
	});

	it('converges to a steady input', () => {
		const ema = new CircularEma(100);
		ema.push(0, 0);
		let out = 0;
		for (let t = 16; t <= 2000; t += 16) out = ema.push(90, t);
		expect(out).toBeCloseTo(90, 3);
	});
});

describe('headingFromEuler', () => {
	it('uses the camera axis when upright (beta = 90)', () => {
		expect(headingFromEuler(0, 90, 0)).toBeCloseTo(0, 6); // facing N
		expect(headingFromEuler(270, 90, 0)).toBeCloseTo(90, 6); // turned clockwise → E
		expect(headingFromEuler(90, 90, 0)).toBeCloseTo(270, 6); // W
	});

	it('is independent of pitch up to and including beta = 90', () => {
		for (const beta of [75, 85, 89.9, 90]) {
			expect(headingFromEuler(300, beta, 0)).toBeCloseTo(60, 4);
		}
	});

	it('handles gimbal lock: at beta = 90 only alpha + gamma matters', () => {
		// Browsers may report the same upright pose with alpha/gamma traded off.
		// Naive `360 − alpha` would read 80° for the second pose; the camera axis gives 60°.
		expect(headingFromEuler(300, 90, 0)).toBeCloseTo(60, 6);
		expect(headingFromEuler(280, 90, 20)).toBeCloseTo(60, 6);
		expect(headingFromEuler(320, 90, -20)).toBeCloseTo(60, 6);
	});

	it('falls back to 360 − alpha when flat', () => {
		expect(headingFromEuler(30, 0, 0)).toBeCloseTo(330, 6);
		expect(headingFromEuler(30, 0, 0, 90)).toBeCloseTo(60, 6);
	});

	it('agrees across the flat/upright hand-over for a portrait pitch', () => {
		const flatish = headingFromEuler(200, 29, 0);
		const uprightish = headingFromEuler(200, 31, 0);
		expect(Math.abs(shortestAngleDelta(flatish, uprightish))).toBeLessThan(1e-6);
	});
});

describe('SweepAccumulator', () => {
	it('locks the first reading as the start', () => {
		const s = new SweepAccumulator();
		s.update(200);
		expect(s.startHeading).toBe(200);
		expect(s.accumulatedDeg).toBe(0);
	});

	it('accumulates a full clockwise turn across the wrap', () => {
		const s = new SweepAccumulator();
		for (let h = 300; h <= 300 + 360; h += 10) s.update(normalizeDeg(h));
		expect(s.accumulatedDeg).toBeCloseTo(360, 6);
		expect(sweepProgress(s.accumulatedDeg)).toBe(360);
	});

	it('turning back reduces progress instead of jumping', () => {
		const s = new SweepAccumulator();
		[350, 0, 10, 5].forEach((h) => s.update(h));
		expect(s.accumulatedDeg).toBeCloseTo(15, 6);
	});

	it('counts counter-clockwise sweeps by magnitude', () => {
		const s = new SweepAccumulator();
		[10, 0, 300, 200].forEach((h) => s.update(h));
		expect(s.accumulatedDeg).toBeCloseTo(-170, 6);
		expect(sweepProgress(s.accumulatedDeg)).toBeCloseTo(170, 6);
	});

	it('reset re-anchors at the given heading', () => {
		const s = new SweepAccumulator();
		[0, 90, 180].forEach((h) => s.update(h));
		s.reset(180);
		s.update(200);
		expect(s.startHeading).toBe(180);
		expect(s.accumulatedDeg).toBeCloseTo(20, 6);
	});
});
