import { describe, expect, it } from 'vitest';
import { CompassSensor } from './compass.svelte.ts';

describe('CompassSensor', () => {
	it('latches hasCompletedSweep once 360° is reached even if heading oscillates back', () => {
		const compass = new CompassSensor();
		compass.setSimulatedHeading(0);
		expect(compass.hasCompletedSweep).toBe(false);

		// Step clockwise in 90° increments to avoid shortest-angle wrap-around
		compass.setSimulatedHeading(90);
		compass.setSimulatedHeading(180);
		compass.setSimulatedHeading(270);
		compass.setSimulatedHeading(0); // +90° -> 360° total
		expect(compass.isSweepComplete).toBe(true);
		expect(compass.hasCompletedSweep).toBe(true);

		// Back up slightly to 350° (net 350°): isSweepComplete drops, but latch stays true
		compass.setSimulatedHeading(350);
		expect(compass.isSweepComplete).toBe(false);
		expect(compass.hasCompletedSweep).toBe(true);

		// Explicit reset clears the latch
		compass.resetSweep();
		expect(compass.hasCompletedSweep).toBe(false);
		expect(compass.accumulatedSweepDeg).toBe(0);
	});

	it('ignores non-finite simulated headings', () => {
		const compass = new CompassSensor();
		compass.setSimulatedHeading(45);
		compass.setSimulatedHeading(Number.NaN);
		compass.setSimulatedHeading(Number.POSITIVE_INFINITY);
		expect(compass.heading).toBe(45);
	});
});
