export type Species = 'tall' | 'gran';

export type BafFactor = 1 | 2;

export interface GpsFix {
	accuracyMeters: number;
	lat: number;
	lon: number;
}
