import {
	deletePlot,
	getAllPlots,
	requestPersistentStorage,
	savePlot,
	type SavedPlot
} from './plotsDb.ts';

/** Reactive, IndexedDB-backed list of saved plots (newest first). Client-only. */
export class PlotStore {
	plots = $state.raw<SavedPlot[]>([]);
	loaded = $state(false);
	error = $state<string | null>(null);

	count = $derived(this.plots.length);

	#persistRequested = false;

	async load(): Promise<void> {
		try {
			this.plots = await getAllPlots();
			this.error = null;
		} catch (err) {
			this.error = err instanceof Error ? err.message : String(err);
		} finally {
			this.loaded = true;
		}
	}

	/** Resolves once the plot is committed to disk; rejects on storage failure. */
	async add(plot: SavedPlot): Promise<void> {
		await savePlot(plot);
		this.plots = [plot, ...this.plots.filter((p) => p.id !== plot.id)];
		if (!this.#persistRequested) {
			this.#persistRequested = true;
			void requestPersistentStorage();
		}
	}

	async remove(id: string): Promise<void> {
		await deletePlot(id);
		this.plots = this.plots.filter((p) => p.id !== id);
	}
}
