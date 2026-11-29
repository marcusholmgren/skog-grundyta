import { describe, expect, it } from 'vitest';
import { evaluateThinning, interpolateThresholds } from './thinning';

describe('interpolateThresholds', () => {
	it('returns exact anchor points for Tall (Pine)', () => {
		expect(interpolateThresholds('tall', 10)).toEqual({ maxBasalArea: 20.0, targetBasalArea: 14.0 });
		expect(interpolateThresholds('tall', 14)).toEqual({ maxBasalArea: 24.5, targetBasalArea: 17.5 });
		expect(interpolateThresholds('tall', 18)).toEqual({ maxBasalArea: 27.5, targetBasalArea: 19.5 });
		expect(interpolateThresholds('tall', 24)).toEqual({ maxBasalArea: 30.5, targetBasalArea: 21.5 });
	});

	it('returns exact anchor points for Gran (Spruce)', () => {
		expect(interpolateThresholds('gran', 10)).toEqual({ maxBasalArea: 22.0, targetBasalArea: 15.5 });
		expect(interpolateThresholds('gran', 16)).toEqual({ maxBasalArea: 29.5, targetBasalArea: 21.0 });
		expect(interpolateThresholds('gran', 20)).toEqual({ maxBasalArea: 33.0, targetBasalArea: 23.5 });
		expect(interpolateThresholds('gran', 24)).toEqual({ maxBasalArea: 35.5, targetBasalArea: 25.5 });
	});

	it('interpolates midpoints linearly (e.g. H = 15.5 m)', () => {
		// Tall between 14 m (24.5 / 17.5) and 16 m (26.0 / 18.5), t = 0.75
		const tall155 = interpolateThresholds('tall', 15.5);
		expect(tall155.maxBasalArea).toBe(25.6);
		expect(tall155.targetBasalArea).toBe(18.3);

		// Gran between 14 m (27.5 / 19.5) and 16 m (29.5 / 21.0), t = 0.75
		const gran155 = interpolateThresholds('gran', 15.5);
		expect(gran155.maxBasalArea).toBe(29.0);
		expect(gran155.targetBasalArea).toBe(20.6);
	});

	it('clamps below 10 m and extrapolates gently above 24 m', () => {
		expect(interpolateThresholds('tall', 7.5)).toEqual({ maxBasalArea: 20.0, targetBasalArea: 14.0 });
		expect(interpolateThresholds('gran', 8.0)).toEqual({ maxBasalArea: 22.0, targetBasalArea: 15.5 });

		// Tall above 24 m: slope max = +0.5/m, target = +0.25/m -> at 26 m: 31.5 / 22.0
		expect(interpolateThresholds('tall', 26)).toEqual({ maxBasalArea: 31.5, targetBasalArea: 22.0 });
		// Gran above 24 m: slope max = +0.5/m, target = +0.5/m -> at 26 m: 36.5 / 26.5
		expect(interpolateThresholds('gran', 26)).toEqual({ maxBasalArea: 36.5, targetBasalArea: 26.5 });
	});
});

describe('evaluateThinning', () => {
	it('classifies stands under 10 m as too_young', () => {
		const res = evaluateThinning({ species: 'tall', dominantHeightM: 8.0, basalArea: 22 });
		expect(res.status).toBe('too_young');
		expect(res.badgeText).toBe('RÖJNINGSFAS');
		expect(res.recommendedRemovalM2).toBe(0);
		expect(res.recommendedRemovalPercent).toBe(0);
		expect(res.recommendationText).toContain('röjningsfas');
	});

	it('classifies stands over 24 m as mature_review with extrapolated thresholds', () => {
		const res = evaluateThinning({ species: 'gran', dominantHeightM: 26.0, basalArea: 38.0 });
		expect(res.status).toBe('mature_review');
		expect(res.badgeText).toBe('HÖG BESTÅNDSHÖJD');
		expect(res.maxBasalArea).toBe(36.5);
		expect(res.targetBasalArea).toBe(26.5);
		expect(res.recommendedRemovalM2).toBe(11.5);
		expect(res.recommendedRemovalPercent).toBe(30);
	});

	it('classifies thinning_needed when G >= G_max and computes removal', () => {
		const res = evaluateThinning({ species: 'tall', dominantHeightM: 15.5, basalArea: 26.0 });
		expect(res.status).toBe('thinning_needed');
		expect(res.badgeText).toBe('GALLRINGSBEHOV');
		expect(res.maxBasalArea).toBe(25.6);
		expect(res.targetBasalArea).toBe(18.3);
		expect(res.recommendedRemovalM2).toBe(7.7);
		expect(res.recommendedRemovalPercent).toBe(30);
		expect(res.recommendationText).toContain('26,0 m²/ha');
		expect(res.recommendationText).toContain('25,6 m²/ha');
	});

	it('classifies approaching when G is within 2.0 m²/ha below G_max', () => {
		// Tall at 16 m: G_max = 26.0, approaching is [24.0, 26.0)
		const atLowerBound = evaluateThinning({ species: 'tall', dominantHeightM: 16, basalArea: 24.0 });
		expect(atLowerBound.status).toBe('approaching');
		expect(atLowerBound.badgeText).toBe('NÄRA GALLRINGSGRÄNS');
		expect(atLowerBound.recommendedRemovalM2).toBe(0);

		const justBelowMax = evaluateThinning({ species: 'tall', dominantHeightM: 16, basalArea: 25.9 });
		expect(justBelowMax.status).toBe('approaching');
	});

	it('classifies no_thinning when G < G_max - 2.0', () => {
		const res = evaluateThinning({ species: 'gran', dominantHeightM: 16, basalArea: 22.0 });
		expect(res.status).toBe('no_thinning');
		expect(res.badgeText).toBe('INGET GALLRINGSBEHOV');
		expect(res.recommendedRemovalM2).toBe(0);
		expect(res.recommendedRemovalPercent).toBe(0);
	});

	it('handles edge cases (G = 0, very high G = 45, and non-finite inputs)', () => {
		const zeroG = evaluateThinning({ species: 'tall', dominantHeightM: 16, basalArea: 0 });
		expect(zeroG.status).toBe('no_thinning');
		expect(zeroG.measuredBasalArea).toBe(0);
		expect(zeroG.gaugeScaleMax).toBeGreaterThanOrEqual(36);

		const highG = evaluateThinning({ species: 'gran', dominantHeightM: 20, basalArea: 45 });
		expect(highG.status).toBe('thinning_needed');
		expect(highG.recommendedRemovalM2).toBe(21.5);
		expect(highG.recommendedRemovalPercent).toBe(48);
		expect(highG.gaugeScaleMax).toBeGreaterThanOrEqual(48);

		const nanInputs = evaluateThinning({
			species: 'tall',
			dominantHeightM: Number.NaN,
			basalArea: Number.POSITIVE_INFINITY
		});
		expect(nanInputs.status).toBe('too_young');
		expect(nanInputs.measuredBasalArea).toBe(0);
		expect(nanInputs.recommendationText).not.toContain('NaN');
		expect(Number.isFinite(nanInputs.gaugeScaleMax)).toBe(true);
		expect(interpolateThresholds('tall', Number.NaN)).toEqual({
			maxBasalArea: 20.0,
			targetBasalArea: 14.0
		});
	});
});
