/**
 * GeoJSON (RFC 7946) and CSV serialisation of saved plots. The `plotsTo*`
 * functions are pure; `downloadPlots` is the only browser-only export.
 */

import type { SavedPlot } from './plotsDb.ts';

// ---------------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------------

/** 6 decimals ≈ 0.1 m — well below GPS accuracy (RFC 7946 §11.2 advises against excess precision). */
const COORD_DECIMALS = 6;

const roundTo = (value: number, decimals: number): number => {
	const f = 10 ** decimals;
	return Math.round(value * f) / f;
};

export interface PlotFeatureProperties {
	id: string;
	createdAt: string;
	gpsAccuracyM: number | null;
	species: SavedPlot['species'];
	baf: SavedPlot['baf'];
	treeCount: number;
	basalAreaM2Ha: number;
	dominantHeightM: number;
	status: SavedPlot['assessment']['status'];
	statusText: string;
	maxBasalArea: number;
	targetBasalArea: number;
	recommendedRemovalM2: number;
	recommendedRemovalPercent: number;
	recommendation: string;
	note: string | null;
}

export interface PlotFeature {
	type: 'Feature';
	id: string;
	/** `null` for plots saved without a GPS fix ("unlocated" feature, RFC 7946 §3.2). */
	geometry: { type: 'Point'; coordinates: [number, number] } | null;
	properties: PlotFeatureProperties;
}

export interface PlotFeatureCollection {
	type: 'FeatureCollection';
	features: PlotFeature[];
}

const hasCoordinates = (
	p: SavedPlot
): p is SavedPlot & { latitude: number; longitude: number } =>
	typeof p.latitude === 'number' &&
	typeof p.longitude === 'number' &&
	Number.isFinite(p.latitude) &&
	Number.isFinite(p.longitude);

export function plotToFeature(plot: SavedPlot): PlotFeature {
	const a = plot.assessment;
	return {
		type: 'Feature',
		id: plot.id,
		geometry: hasCoordinates(plot)
			? {
					type: 'Point',
					// RFC 7946: [longitude, latitude], WGS 84.
					coordinates: [roundTo(plot.longitude, COORD_DECIMALS), roundTo(plot.latitude, COORD_DECIMALS)]
				}
			: null,
		properties: {
			id: plot.id,
			createdAt: plot.createdAt,
			gpsAccuracyM: plot.gpsAccuracyM === null ? null : roundTo(plot.gpsAccuracyM, 1),
			species: plot.species,
			baf: plot.baf,
			treeCount: plot.treeCount,
			basalAreaM2Ha: plot.basalAreaM2Ha,
			dominantHeightM: plot.dominantHeightM,
			status: a.status,
			statusText: a.badgeText,
			maxBasalArea: a.maxBasalArea,
			targetBasalArea: a.targetBasalArea,
			recommendedRemovalM2: a.recommendedRemovalM2,
			recommendedRemovalPercent: a.recommendedRemovalPercent,
			recommendation: a.recommendationText,
			note: plot.note?.trim() ? plot.note.trim() : null
		}
	};
}

export interface GeoJsonOptions {
	/**
	 * `true` (default) keeps plots without a fix as features with `geometry: null`,
	 * so no measurement is lost. `false` drops them (for tools that reject null geometry).
	 */
	includeUnlocated?: boolean;
}

export function plotsToGeoJson(plots: SavedPlot[], { includeUnlocated = true }: GeoJsonOptions = {}): string {
	const collection: PlotFeatureCollection = {
		type: 'FeatureCollection',
		features: plots.filter((p) => includeUnlocated || hasCoordinates(p)).map(plotToFeature)
	};
	return JSON.stringify(collection, null, 2);
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

export const CSV_COLUMNS = [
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
] as const;

export interface CsvOptions {
	/** `';'` (default) opens directly in Swedish-locale Excel; `','` for international tools. */
	delimiter?: ';' | ',';
	/**
	 * Decimal separator for numbers. Defaults to `','` with `';'` delimiter (Swedish
	 * Excel parses `64,621400` as a number but `64.621400` as text) and `'.'` otherwise.
	 */
	decimalSeparator?: '.' | ',';
	/** Prefix a UTF-8 BOM so Excel detects UTF-8 (å, ä, ö). Default `true`. */
	bom?: boolean;
}

const BOM = '\uFEFF';

/** Characters that make spreadsheet apps treat a cell as a formula (CSV injection). */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

function formatNumber(value: number | null, decimals: number | null, decimalSep: '.' | ','): string {
	if (value === null || !Number.isFinite(value)) return '';
	const s = decimals === null ? String(value) : value.toFixed(decimals);
	return decimalSep === ',' ? s.replace('.', ',') : s;
}

function escapeCell(raw: string, delimiter: string): string {
	if (raw.includes('"') || raw.includes(delimiter) || /[\r\n]/.test(raw)) {
		return `"${raw.replace(/"/g, '""')}"`;
	}
	return raw;
}

/** Free text from the user: neutralise formula triggers, then escape. */
function textCell(raw: string | undefined, delimiter: string): string {
	const s = (raw ?? '').trim();
	return escapeCell(FORMULA_TRIGGER.test(s) ? `'${s}` : s, delimiter);
}

export function plotsToCsv(plots: SavedPlot[], options: CsvOptions = {}): string {
	const delimiter = options.delimiter ?? ';';
	const dec = options.decimalSeparator ?? (delimiter === ';' ? ',' : '.');
	const bom = options.bom ?? true;
	const num = (v: number | null, decimals: number | null = null) => formatNumber(v, decimals, dec);

	const rows = plots.map((p) => {
		const a = p.assessment;
		const cells: Record<(typeof CSV_COLUMNS)[number], string> = {
			id: escapeCell(p.id, delimiter),
			createdAt: escapeCell(p.createdAt, delimiter),
			latitude: num(p.latitude, COORD_DECIMALS),
			longitude: num(p.longitude, COORD_DECIMALS),
			gpsAccuracyM: num(p.gpsAccuracyM, 1),
			species: p.species,
			baf: num(p.baf),
			treeCount: num(p.treeCount),
			basalAreaM2Ha: num(p.basalAreaM2Ha, 1),
			dominantHeightM: num(p.dominantHeightM, 1),
			status: a.status,
			maxBasalArea: num(a.maxBasalArea, 1),
			targetBasalArea: num(a.targetBasalArea, 1),
			recommendedRemovalPercent: num(a.recommendedRemovalPercent),
			note: textCell(p.note, delimiter)
		};
		return CSV_COLUMNS.map((c) => cells[c]).join(delimiter);
	});

	// RFC 4180: CRLF line breaks.
	return (bom ? BOM : '') + [CSV_COLUMNS.join(delimiter), ...rows].join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Download (browser only)
// ---------------------------------------------------------------------------

export type ExportFormat = 'geojson' | 'csv';

/** `provytor-YYYY-MM-DD.<ext>` using the device's local date. */
export function exportFilename(format: ExportFormat, date = new Date()): string {
	const y = date.getFullYear();
	const m = String(date.getMonth() + 1).padStart(2, '0');
	const d = String(date.getDate()).padStart(2, '0');
	return `provytor-${y}-${m}-${d}.${format}`;
}

export function downloadPlots(plots: SavedPlot[], format: ExportFormat, date = new Date()): string {
	const [content, type] =
		format === 'geojson'
			? [plotsToGeoJson(plots), 'application/geo+json']
			: [plotsToCsv(plots), 'text/csv;charset=utf-8'];
	const filename = exportFilename(format, date);

	// iOS standalone PWAs handle Web Share with Files reliably; <a download> on blob: can trap the webview.
	if (typeof navigator !== 'undefined' && typeof navigator.canShare === 'function') {
		const file = new File([content], filename, { type });
		if (navigator.canShare({ files: [file] })) {
			void navigator.share({ files: [file], title: filename }).catch(() => {
				// User cancelled the share sheet.
			});
			return filename;
		}
	}

	const url = URL.createObjectURL(new Blob([content], { type }));
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	a.rel = 'noopener';
	a.style.display = 'none';
	document.body.append(a);
	a.click();
	a.remove();
	// Revoking synchronously can cancel the download in some browsers.
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	return filename;
}
