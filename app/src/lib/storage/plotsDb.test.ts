import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateThinning } from '#lib/forestry/thinning.ts';
import { getAllPlots, newPlotId, savePlot, type SavedPlot } from './plotsDb.ts';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('plotsDb', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('generates valid RFC 4122 v4 UUIDs with and without crypto.randomUUID', () => {
		expect(newPlotId()).toMatch(UUID_V4_RE);

		const origCrypto = globalThis.crypto;
		vi.stubGlobal('crypto', {
			getRandomValues: origCrypto.getRandomValues.bind(origCrypto)
		});
		expect(newPlotId()).toMatch(UUID_V4_RE);
	});

	it('rejects cleanly when indexedDB is unavailable (SSR / restricted mode)', async () => {
		vi.stubGlobal('indexedDB', undefined);
		const samplePlot: SavedPlot = {
			id: newPlotId(),
			createdAt: '2026-11-29T12:00:00.000Z',
			latitude: null,
			longitude: null,
			gpsAccuracyM: null,
			species: 'tall',
			baf: 1,
			treeCount: 10,
			basalAreaM2Ha: 10,
			dominantHeightM: 15.5,
			assessment: evaluateThinning({ species: 'tall', dominantHeightM: 15.5, basalArea: 10 })
		};

		await expect(getAllPlots()).rejects.toThrow(/IndexedDB is not available/i);
		await expect(savePlot(samplePlot)).rejects.toThrow(/IndexedDB is not available/i);
	});
});
