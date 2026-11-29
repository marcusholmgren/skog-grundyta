import type { ThinningAssessment } from '#lib/forestry/thinning.ts';

export type Species = 'tall' | 'gran';

export type BafFactor = 1 | 2;

/** What the result sheet hands over when the user taps "Spara provyta". */
export interface SavePlotInput {
	dominantHeightM: number;
	assessment: ThinningAssessment;
	note: string;
}
