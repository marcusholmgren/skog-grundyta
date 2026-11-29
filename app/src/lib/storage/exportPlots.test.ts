import { describe, expect, it } from 'vitest';
import { evaluateThinning } from '#lib/forestry/thinning.ts';
import {
	CSV_COLUMNS,
	exportFilename,
	plotsToCsv,
	plotsToGeoJson,
	type PlotFeatureCollection
} from './exportPlots.ts';
import type { SavedPlot } from './plotsDb.ts';

function makePlot(overrides: Partial<SavedPlot> = {}): SavedPlot {
	const species = overrides.species ?? 'tall';
	const basalAreaM2Ha = overrides.basalAreaM2Ha ?? 28;
	const dominantHeightM = overrides.dominantHeightM ?? 15.5;
	return {
		id: '4f0c6d1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f',
		createdAt: '2026-11-29T10:15:00.000Z',
		latitude: 64.6214321,
		longitude: 20.9521987,
		gpsAccuracyM: 4.27,
		species,
		baf: 2,
		treeCount: 14,
		basalAreaM2Ha,
		dominantHeightM,
		assessment: evaluateThinning({ species, dominantHeightM, basalArea: basalAreaM2Ha }),
		note: 'Sydsluttning, gallringsmoget',
		...overrides
	};
}

const parse = (s: string) => JSON.parse(s) as PlotFeatureCollection;

describe('plotsToGeoJson', () => {
	it('produces an RFC 7946 FeatureCollection with [lon, lat] points', () => {
		const fc = parse(plotsToGeoJson([makePlot()]));
		expect(fc.type).toBe('FeatureCollection');
		expect(fc).not.toHaveProperty('crs'); // RFC 7946 removed `crs`; WGS 84 is implied
		expect(fc.features).toHaveLength(1);
		const f = fc.features[0];
		expect(f.type).toBe('Feature');
		expect(f.geometry).toEqual({ type: 'Point', coordinates: [20.952199, 64.621432] });
	});

	it('puts all plot metrics in flat properties', () => {
		const f = parse(plotsToGeoJson([makePlot()])).features[0];
		expect(f.id).toBe('4f0c6d1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f');
		expect(f.properties).toMatchObject({
			createdAt: '2026-11-29T10:15:00.000Z',
			gpsAccuracyM: 4.3,
			species: 'tall',
			baf: 2,
			treeCount: 14,
			basalAreaM2Ha: 28,
			dominantHeightM: 15.5,
			status: 'thinning_needed',
			note: 'Sydsluttning, gallringsmoget'
		});
		expect(f.properties.maxBasalArea).toBeGreaterThan(0);
		expect(f.properties.recommendedRemovalPercent).toBeGreaterThan(0);
		// Properties must be flat (QGIS attribute tables can't show nested objects).
		for (const v of Object.values(f.properties)) expect(typeof v).not.toBe('object');
	});

	it('keeps plots without a fix as null-geometry features by default', () => {
		const fc = parse(plotsToGeoJson([makePlot({ latitude: null, longitude: null, gpsAccuracyM: null })]));
		expect(fc.features[0].geometry).toBeNull();
		expect(fc.features[0].properties.gpsAccuracyM).toBeNull();
	});

	it('can drop unlocated plots', () => {
		const plots = [makePlot(), makePlot({ id: 'x', latitude: null, longitude: null })];
		expect(parse(plotsToGeoJson(plots, { includeUnlocated: false })).features).toHaveLength(1);
	});

	it('serialises an empty list as an empty collection', () => {
		expect(parse(plotsToGeoJson([]))).toEqual({ type: 'FeatureCollection', features: [] });
	});

	it('normalises an empty note to null', () => {
		const f = parse(plotsToGeoJson([makePlot({ note: '   ' })])).features[0];
		expect(f.properties.note).toBeNull();
	});
});

describe('plotsToCsv', () => {
	const lines = (csv: string) => csv.replace(/^\uFEFF/, '').split('\r\n');

	it('starts with a UTF-8 BOM and the exact header row', () => {
		const csv = plotsToCsv([]);
		expect(csv.startsWith('\uFEFF')).toBe(true);
		expect(lines(csv)[0]).toBe(CSV_COLUMNS.join(';'));
		expect(CSV_COLUMNS).toEqual([
			'id',
			'createdAt',
			'latitude',
			'longitude',
			'gpsAccuracyM',
			'species',
			'baf',
			'treeCount',
			'basalAreaM2Ha',
			'dominantHeightM',
			'status',
			'maxBasalArea',
			'targetBasalArea',
			'recommendedRemovalPercent',
			'note'
		]);
	});

	it('defaults to Swedish Excel format: semicolon + decimal comma, CRLF', () => {
		const csv = plotsToCsv([makePlot()]);
		const row = lines(csv)[1].split(';');
		expect(row[2]).toBe('64,621432');
		expect(row[3]).toBe('20,952199');
		expect(row[4]).toBe('4,3');
		expect(row[5]).toBe('tall');
		expect(row[8]).toBe('28,0');
		expect(row[10]).toBe('thinning_needed');
		expect(row[14]).toBe('Sydsluttning, gallringsmoget');
		expect(csv.endsWith('\r\n')).toBe(true);
	});

	it('supports comma delimiter with decimal point and quotes cells that need it', () => {
		const csv = plotsToCsv([makePlot()], { delimiter: ',', bom: false });
		expect(csv.startsWith('id,')).toBe(true);
		const row = lines(csv)[1];
		expect(row).toContain(',64.621432,20.952199,4.3,tall,2,14,28.0,15.5,thinning_needed,');
		expect(row.endsWith(',"Sydsluttning, gallringsmoget"')).toBe(true);
	});

	it('escapes quotes and newlines (RFC 4180)', () => {
		const csv = plotsToCsv([makePlot({ note: 'Stor "myrstack"\nvid stigen' })], { bom: false });
		expect(csv).toContain(';"Stor ""myrstack""\nvid stigen"\r\n');
	});

	it('neutralises spreadsheet formula injection in notes', () => {
		const csv = plotsToCsv([makePlot({ note: '=HYPERLINK("http://x")' })], { bom: false });
		expect(lines(csv)[1].endsWith(';"\'=HYPERLINK(""http://x"")"')).toBe(true);
	});

	it('leaves missing values empty', () => {
		const csv = plotsToCsv([makePlot({ latitude: null, longitude: null, gpsAccuracyM: null, note: undefined })]);
		const row = lines(csv)[1].split(';');
		expect(row[2]).toBe('');
		expect(row[3]).toBe('');
		expect(row[4]).toBe('');
		expect(row[14]).toBe('');
		expect(row).toHaveLength(CSV_COLUMNS.length);
	});

	it('writes one row per plot in input order', () => {
		const csv = plotsToCsv([makePlot({ id: 'a' }), makePlot({ id: 'b' })]);
		expect(lines(csv).slice(1, 3).map((l) => l.split(';')[0])).toEqual(['a', 'b']);
	});
});

describe('exportFilename', () => {
	it('uses the local calendar date', () => {
		expect(exportFilename('geojson', new Date(2026, 0, 5, 23, 59))).toBe('provytor-2026-01-05.geojson');
		expect(exportFilename('csv', new Date(2026, 10, 29))).toBe('provytor-2026-11-29.csv');
	});
});
