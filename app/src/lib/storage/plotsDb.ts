/**
 * Minimal typed wrapper around native IndexedDB for offline plot storage.
 * No third-party dependencies. Browser-only: every helper rejects if
 * `indexedDB` is unavailable (SSR, very old browsers, some private modes).
 */

import type { ThinningAssessment, TreeSpecies } from '#lib/forestry/thinning.ts';

export const DB_NAME = 'relaskop-skog-db';
export const DB_VERSION = 1;
export const STORE_PLOTS = 'plots';

export interface SavedPlot {
	id: string;
	/** ISO-8601 timestamp. */
	createdAt: string;
	latitude: number | null;
	longitude: number | null;
	gpsAccuracyM: number | null;
	species: TreeSpecies;
	baf: 1 | 2;
	treeCount: number;
	basalAreaM2Ha: number;
	dominantHeightM: number;
	assessment: ThinningAssessment;
	/** Short optional field note, e.g. "Sydsluttning, gallringsmoget". */
	note?: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
	if (dbPromise) return dbPromise;
	dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
		if (typeof indexedDB === 'undefined') {
			reject(new Error('IndexedDB is not available in this environment'));
			return;
		}
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onupgradeneeded = () => {
			const db = request.result;
			if (!db.objectStoreNames.contains(STORE_PLOTS)) {
				const store = db.createObjectStore(STORE_PLOTS, { keyPath: 'id' });
				store.createIndex('createdAt', 'createdAt');
			}
		};
		request.onsuccess = () => {
			const db = request.result;
			// Another tab (e.g. a newer app version) wants to upgrade: let it.
			db.onversionchange = () => {
				db.close();
				dbPromise = null;
			};
			db.onclose = () => {
				dbPromise = null;
			};
			resolve(db);
		};
		request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
		request.onblocked = () =>
			reject(new Error('IndexedDB upgrade blocked by another open tab of the app'));
	}).catch((err: unknown) => {
		dbPromise = null;
		throw err;
	});
	return dbPromise;
}

/**
 * Run `fn` in a transaction and resolve with its result only once the
 * transaction has committed — so a resolved `savePlot` means the plot is on disk.
 */
async function withStore<T>(
	mode: IDBTransactionMode,
	fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	const db = await openDb();
	return new Promise<T>((resolve, reject) => {
		const tx = db.transaction(STORE_PLOTS, mode);
		const request = fn(tx.objectStore(STORE_PLOTS));
		tx.oncomplete = () => resolve(request.result);
		tx.onerror = () => reject(tx.error ?? request.error ?? new Error('IndexedDB transaction failed'));
		tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
	});
}

/** RFC 4122 v4 id; falls back to getRandomValues where randomUUID is missing (non-secure context). */
export function newPlotId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	const b = crypto.getRandomValues(new Uint8Array(16));
	b[6] = (b[6] & 0x0f) | 0x40;
	b[8] = (b[8] & 0x3f) | 0x80;
	const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Insert or replace a plot (by `id`). */
export async function savePlot(plot: SavedPlot): Promise<void> {
	// $state proxies can't be structured-cloned; store a plain snapshot.
	const plain = JSON.parse(JSON.stringify(plot)) as SavedPlot;
	await withStore('readwrite', (store) => store.put(plain));
}

/** All plots, newest first. */
export async function getAllPlots(): Promise<SavedPlot[]> {
	const plots = await withStore('readonly', (store) => store.getAll() as IDBRequest<SavedPlot[]>);
	return plots.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

export async function deletePlot(id: string): Promise<void> {
	await withStore('readwrite', (store) => store.delete(id));
}

export async function clearAllPlots(): Promise<void> {
	await withStore('readwrite', (store) => store.clear());
}

/**
 * Ask the browser not to evict our storage under pressure. Best effort: the
 * browser may decline (Chrome grants it for installed / engaged sites).
 */
export async function requestPersistentStorage(): Promise<boolean> {
	try {
		if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
		if (await navigator.storage.persisted()) return true;
		return await navigator.storage.persist();
	} catch {
		return false;
	}
}
