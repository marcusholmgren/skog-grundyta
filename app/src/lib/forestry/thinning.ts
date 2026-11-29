export type TreeSpecies = 'tall' | 'gran';

export type ThinningStatus =
	| 'too_young'
	| 'no_thinning'
	| 'approaching'
	| 'thinning_needed'
	| 'mature_review';

export interface ThinningInput {
	species: TreeSpecies;
	dominantHeightM: number;
	basalArea: number;
}

export interface ThinningAssessment {
	status: ThinningStatus;
	badgeText: string;
	recommendationText: string;
	measuredBasalArea: number;
	maxBasalArea: number;
	targetBasalArea: number;
	recommendedRemovalM2: number;
	recommendedRemovalPercent: number;
	gaugeScaleMax: number;
}

interface AnchorPoint {
	heightM: number;
	maxG: number;
	targetG: number;
}

/**
 * Skogsstyrelsen-inspired thinning template anchor points for Northern Sweden
 * (Norra Sverige, site index ~T18–T22 / G18–G22).
 */
const ANCHOR_CURVES: Record<TreeSpecies, readonly AnchorPoint[]> = {
	tall: [
		{ heightM: 10, maxG: 20.0, targetG: 14.0 },
		{ heightM: 12, maxG: 22.5, targetG: 16.0 },
		{ heightM: 14, maxG: 24.5, targetG: 17.5 },
		{ heightM: 16, maxG: 26.0, targetG: 18.5 },
		{ heightM: 18, maxG: 27.5, targetG: 19.5 },
		{ heightM: 20, maxG: 28.5, targetG: 20.5 },
		{ heightM: 22, maxG: 29.5, targetG: 21.0 },
		{ heightM: 24, maxG: 30.5, targetG: 21.5 }
	],
	gran: [
		{ heightM: 10, maxG: 22.0, targetG: 15.5 },
		{ heightM: 12, maxG: 25.0, targetG: 17.5 },
		{ heightM: 14, maxG: 27.5, targetG: 19.5 },
		{ heightM: 16, maxG: 29.5, targetG: 21.0 },
		{ heightM: 18, maxG: 31.5, targetG: 22.5 },
		{ heightM: 20, maxG: 33.0, targetG: 23.5 },
		{ heightM: 22, maxG: 34.5, targetG: 24.5 },
		{ heightM: 24, maxG: 35.5, targetG: 25.5 }
	]
};

function round1(value: number): number {
	return Math.round(value * 10) / 10;
}

function formatSv(value: number): string {
	return value.toFixed(1).replace('.', ',');
}

/**
 * Piecewise linear interpolation of upper thinning threshold (G_max) and
 * post-thinning target basal area (G_target) for Northern Sweden.
 * Clamps below 10 m and extrapolates linearly using the upper segment slope above 24 m.
 */
export function interpolateThresholds(
	species: TreeSpecies,
	dominantHeightM: number
): { maxBasalArea: number; targetBasalArea: number } {
	const safeHeight = Number.isFinite(dominantHeightM) ? dominantHeightM : 0;
	const curve = ANCHOR_CURVES[species];
	const first = curve[0];
	const last = curve[curve.length - 1];

	if (safeHeight <= first.heightM) {
		return { maxBasalArea: first.maxG, targetBasalArea: first.targetG };
	}

	if (safeHeight >= last.heightM) {
		const prev = curve[curve.length - 2];
		const dh = last.heightM - prev.heightM;
		const extraH = safeHeight - last.heightM;
		const maxSlope = (last.maxG - prev.maxG) / dh;
		const targetSlope = (last.targetG - prev.targetG) / dh;

		return {
			maxBasalArea: round1(last.maxG + extraH * maxSlope),
			targetBasalArea: round1(last.targetG + extraH * targetSlope)
		};
	}

	for (let i = 0; i < curve.length - 1; i++) {
		const lo = curve[i];
		const hi = curve[i + 1];
		if (safeHeight >= lo.heightM && safeHeight <= hi.heightM) {
			const t = (safeHeight - lo.heightM) / (hi.heightM - lo.heightM);
			return {
				maxBasalArea: round1(lo.maxG + t * (hi.maxG - lo.maxG)),
				targetBasalArea: round1(lo.targetG + t * (hi.targetG - lo.targetG))
			};
		}
	}

	return { maxBasalArea: last.maxG, targetBasalArea: last.targetG };
}

/**
 * Evaluates a relascope plot measurement against Northern Sweden thinning
 * guidelines (Gallringsmallar för Norra Sverige).
 */
export function evaluateThinning(input: ThinningInput): ThinningAssessment {
	const rawHeight = Number.isFinite(input.dominantHeightM) ? input.dominantHeightM : 0;
	const rawBasal = Number.isFinite(input.basalArea) ? input.basalArea : 0;
	const heightM = Math.max(0, round1(rawHeight));
	const measuredBasalArea = Math.max(0, round1(rawBasal));
	const { maxBasalArea, targetBasalArea } = interpolateThresholds(input.species, heightM);

	const gaugeScaleMax = Math.max(
		36,
		Math.ceil((Math.max(measuredBasalArea, maxBasalArea) + 4) / 4) * 4
	);

	const hStr = formatSv(heightM);
	const gStr = formatSv(measuredBasalArea);
	const maxStr = formatSv(maxBasalArea);
	const targetStr = formatSv(targetBasalArea);

	if (heightM < 10) {
		return {
			status: 'too_young',
			badgeText: 'RÖJNINGSFAS',
			recommendationText: `Beståndshöjden (${hStr} m) är under 10,0 m — för lågt för gallring (röjningsfas).`,
			measuredBasalArea,
			maxBasalArea,
			targetBasalArea,
			recommendedRemovalM2: 0,
			recommendedRemovalPercent: 0,
			gaugeScaleMax
		};
	}

	if (heightM > 24) {
		const removalM2 =
			measuredBasalArea >= maxBasalArea ? round1(Math.max(0, measuredBasalArea - targetBasalArea)) : 0;
		const removalPct =
			measuredBasalArea > 0 && removalM2 > 0
				? Math.round((removalM2 / measuredBasalArea) * 100)
				: 0;

		return {
			status: 'mature_review',
			badgeText: 'HÖG BESTÅNDSHÖJD',
			recommendationText: `Hög beståndshöjd (${hStr} m) — bedöm slutavverkning eller försiktig gallring. Extrapolerad gallringsgräns: ${maxStr} m²/ha (mål ${targetStr} m²/ha).`,
			measuredBasalArea,
			maxBasalArea,
			targetBasalArea,
			recommendedRemovalM2: removalM2,
			recommendedRemovalPercent: removalPct,
			gaugeScaleMax
		};
	}

	if (measuredBasalArea >= maxBasalArea) {
		const recommendedRemovalM2 = round1(Math.max(0, measuredBasalArea - targetBasalArea));
		const recommendedRemovalPercent =
			measuredBasalArea > 0 ? Math.round((recommendedRemovalM2 / measuredBasalArea) * 100) : 0;
		const remStr = formatSv(recommendedRemovalM2);

		return {
			status: 'thinning_needed',
			badgeText: 'GALLRINGSBEHOV',
			recommendationText: `Grundytan (${gStr} m²/ha) överstiger gallringsgränsen (${maxStr} m²/ha) vid ${hStr} m höjd. Rekommenderat uttag: ca ${recommendedRemovalPercent} % (${remStr} m²/ha) ned till målgrundyta ${targetStr} m²/ha.`,
			measuredBasalArea,
			maxBasalArea,
			targetBasalArea,
			recommendedRemovalM2,
			recommendedRemovalPercent,
			gaugeScaleMax
		};
	}

	if (measuredBasalArea >= maxBasalArea - 2.0) {
		return {
			status: 'approaching',
			badgeText: 'NÄRA GALLRINGSGRÄNS',
			recommendationText: `Grundytan (${gStr} m²/ha) närmar sig gallringsgränsen (${maxStr} m²/ha) vid ${hStr} m höjd. Planera gallring inom 2–4 år.`,
			measuredBasalArea,
			maxBasalArea,
			targetBasalArea,
			recommendedRemovalM2: 0,
			recommendedRemovalPercent: 0,
			gaugeScaleMax
		};
	}

	return {
		status: 'no_thinning',
		badgeText: 'INGET GALLRINGSBEHOV',
		recommendationText: `Grundytan (${gStr} m²/ha) ligger under gallringsgränsen (${maxStr} m²/ha) vid ${hStr} m höjd — gott tillväxtutrymme kvar.`,
		measuredBasalArea,
		maxBasalArea,
		targetBasalArea,
		recommendedRemovalM2: 0,
		recommendedRemovalPercent: 0,
		gaugeScaleMax
	};
}
