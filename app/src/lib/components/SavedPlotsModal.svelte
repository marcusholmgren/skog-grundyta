<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { fly } from 'svelte/transition';
	import { THINNING_STATUS_STYLES } from '#lib/forestry/thinningStyles.ts';
	import type { ExportFormat } from '#lib/storage/exportPlots.ts';
	import type { SavedPlot } from '#lib/storage/plotsDb.ts';

	interface Props {
		plots: SavedPlot[];
		loaded: boolean;
		error: string | null;
		onDelete: (id: string) => Promise<void>;
		onExport: (format: ExportFormat) => void;
		onClose: () => void;
	}

	let { plots, loaded, error, onDelete, onExport, onClose }: Props = $props();

	/** Plot awaiting delete confirmation (inline two-step, no blocking confirm()). */
	let confirmingId = $state<string | null>(null);
	let deletingId = $state<string | null>(null);

	let unlocatedCount = $derived(plots.filter((p) => p.latitude === null || p.longitude === null).length);

	const dateFmt = new Intl.DateTimeFormat('sv-SE', {
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	});

	function formatDate(iso: string): string {
		const d = new Date(iso);
		return Number.isNaN(d.getTime()) ? iso : dateFmt.format(d);
	}

	function formatCoords(p: SavedPlot): string | null {
		if (p.latitude === null || p.longitude === null) return null;
		const ns = p.latitude >= 0 ? 'N' : 'S';
		const ew = p.longitude >= 0 ? 'E' : 'W';
		return `${Math.abs(p.latitude).toFixed(5)}°${ns}, ${Math.abs(p.longitude).toFixed(5)}°${ew}`;
	}

	async function confirmDelete(id: string) {
		deletingId = id;
		try {
			await onDelete(id);
			confirmingId = null;
		} finally {
			deletingId = null;
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		event.preventDefault();
		if (confirmingId) confirmingId = null;
		else onClose();
	}

	const focusOnMount: Attachment<HTMLElement> = (node) => {
		node.focus();
	};
</script>

<div
	class="absolute inset-0 z-40 bg-slate-950/70 backdrop-blur-sm flex items-end justify-center"
	role="presentation"
	onclick={(e) => {
		if (e.target === e.currentTarget) onClose();
	}}
>
	<div
		class="w-full max-h-[92dvh] flex flex-col bg-surface-container-lowest/95 backdrop-blur-2xl border-t border-white/15 rounded-t-3xl shadow-2xl text-on-surface outline-none"
		role="dialog"
		aria-modal="true"
		aria-labelledby="saved-plots-title"
		tabindex="-1"
		onkeydown={handleKeydown}
		transition:fly={{ y: 40, duration: 200 }}
		{@attach focusOnMount}
	>
		<!-- Header -->
		<div class="flex flex-col items-center gap-2 px-4 pt-4 pb-3 border-b border-white/10">
			<button
				type="button"
				onclick={onClose}
				aria-label="Stäng provytor"
				class="w-12 h-1.5 rounded-full bg-slate-600/70 hover:bg-slate-400 transition cursor-pointer"
			></button>
			<div class="flex items-center justify-between w-full">
				<div class="flex items-center gap-2">
					<span class="w-2.5 h-2.5 rounded-full bg-amber-450 shadow-glow-amber"></span>
					<h2 id="saved-plots-title" class="text-lg font-semibold tracking-tight text-white">
						Sparade provytor
					</h2>
					<span
						class="font-mono text-xs font-bold px-1.5 py-0.5 rounded bg-surface-variant text-slate-200 tabular-nums"
					>
						{plots.length}
					</span>
				</div>
				<button
					type="button"
					onclick={onClose}
					class="px-2.5 py-1 rounded-xl bg-surface-variant/80 text-xs font-mono text-slate-200 hover:text-amber-450 transition active:scale-95 cursor-pointer"
				>
					Stäng
				</button>
			</div>
			<div class="flex items-center gap-1.5 w-full font-mono text-[10px] text-slate-400">
				<svg class="w-3 h-3 text-emerald-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
					<path
						d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"
					></path>
				</svg>
				Lagrade offline på enheten (IndexedDB)
			</div>
		</div>

		<!-- List -->
		<div class="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2 min-h-[160px]">
			{#if error}
				<p
					class="text-xs font-mono text-red-300 bg-red-950/50 border border-red-500/40 rounded-lg px-3 py-2"
					role="alert"
				>
					Kunde inte läsa lokal lagring: {error}
				</p>
			{:else if !loaded}
				<p class="text-xs font-mono text-slate-400 text-center py-8">Läser provytor…</p>
			{:else if plots.length === 0}
				<div class="flex flex-col items-center gap-1.5 text-center py-8">
					<span class="font-mono text-xs text-slate-300">Inga sparade provytor ännu</span>
					<span class="text-[11px] text-slate-500 max-w-[260px]">
						Avsluta ett svep och tryck <strong class="text-slate-300">Spara provyta</strong> — ytorna
						sparas offline med GPS-position.
					</span>
				</div>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each plots as plot (plot.id)}
						{@const style = THINNING_STATUS_STYLES[plot.assessment.status]}
						{@const coords = formatCoords(plot)}
						<li
							class="bg-surface-container border border-white/10 rounded-xl p-3 flex flex-col gap-2 shadow-md"
							out:fly={{ x: -24, duration: 160 }}
						>
							<!-- Row 1: time + status -->
							<div class="flex items-start justify-between gap-2">
								<div class="flex flex-col leading-tight min-w-0">
									<span class="font-mono text-xs font-bold text-white tabular-nums">
										{formatDate(plot.createdAt)}
									</span>
									{#if coords}
										<span class="font-mono text-[10px] text-slate-400 tabular-nums truncate">
											{coords}
											{#if plot.gpsAccuracyM !== null}
												<span class="text-slate-500">• ±{Math.round(plot.gpsAccuracyM)} m</span>
											{/if}
										</span>
									{:else}
										<span class="font-mono text-[10px] text-orange-300/90">Ingen GPS-position</span>
									{/if}
								</div>
								<span
									class="shrink-0 flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-mono text-[9px] font-bold uppercase tracking-wide {style.box} {style.title}"
								>
									<span class="w-1.5 h-1.5 rounded-full {style.dot}"></span>
									{plot.assessment.badgeText}
								</span>
							</div>

							<!-- Row 2: metrics -->
							<div class="grid grid-cols-4 gap-1.5 font-mono tabular-nums">
								<div class="flex flex-col leading-tight">
									<span class="text-[9px] uppercase text-slate-500">Grundyta</span>
									<span class="text-sm font-bold text-primary-container">
										{plot.basalAreaM2Ha.toFixed(1)}<span class="text-[9px] font-normal text-slate-400">
											m²/ha</span
										>
									</span>
								</div>
								<div class="flex flex-col leading-tight">
									<span class="text-[9px] uppercase text-slate-500">Höjd</span>
									<span class="text-sm font-bold text-white">
										{plot.dominantHeightM.toFixed(1)}<span class="text-[9px] font-normal text-slate-400">
											m</span
										>
									</span>
								</div>
								<div class="flex flex-col leading-tight">
									<span class="text-[9px] uppercase text-slate-500">Trädslag</span>
									<span class="text-sm font-bold text-white uppercase">{plot.species}</span>
								</div>
								<div class="flex flex-col leading-tight text-right">
									<span class="text-[9px] uppercase text-slate-500">BAF • träd</span>
									<span class="text-sm font-bold text-white">{plot.baf} • {plot.treeCount}</span>
								</div>
							</div>

							{#if plot.assessment.recommendedRemovalPercent > 0}
								<span class="font-mono text-[10px] text-slate-300 tabular-nums">
									Uttag ~{plot.assessment.recommendedRemovalPercent} % ned till {plot.assessment.targetBasalArea.toFixed(
										1
									)} m²/ha
								</span>
							{/if}

							<!-- Row 3: note + delete -->
							<div class="flex items-end justify-between gap-2">
								<p class="text-[11px] italic text-slate-300 min-w-0 break-words select-text">
									{plot.note ?? ''}
								</p>
								{#if confirmingId === plot.id}
									<div class="flex items-center gap-1 shrink-0">
										<button
											type="button"
											onclick={() => (confirmingId = null)}
											class="h-8 px-2.5 rounded-lg bg-surface-variant text-slate-200 font-mono text-[11px] active:scale-95 transition cursor-pointer"
										>
											Avbryt
										</button>
										<button
											type="button"
											onclick={() => confirmDelete(plot.id)}
											disabled={deletingId === plot.id}
											class="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-mono text-[11px] font-bold active:scale-95 transition cursor-pointer"
										>
											{deletingId === plot.id ? 'Tar bort…' : 'Ta bort'}
										</button>
									</div>
								{:else}
									<button
										type="button"
										onclick={() => (confirmingId = plot.id)}
										aria-label="Ta bort provyta från {formatDate(plot.createdAt)}"
										class="shrink-0 h-8 w-8 rounded-lg border border-white/10 bg-slate-900/70 hover:border-red-500/60 hover:text-red-300 text-slate-400 flex items-center justify-center active:scale-95 transition cursor-pointer"
									>
										<svg
											class="w-4 h-4"
											fill="none"
											stroke="currentColor"
											stroke-linecap="round"
											stroke-linejoin="round"
											stroke-width="2"
											viewBox="0 0 24 24"
											aria-hidden="true"
										>
											<polyline points="3 6 5 6 21 6"></polyline>
											<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path>
											<path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path>
										</svg>
									</button>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<!-- Export Actions -->
		<footer class="px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t border-white/10 flex flex-col gap-2">
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					onclick={() => onExport('geojson')}
					disabled={plots.length === 0}
					class="h-13 bg-gradient-to-b from-amber-450 to-amber-550 border-t border-amber-300 text-slate-950 rounded-xl flex flex-col items-center justify-center leading-tight shadow-glow-amber disabled:opacity-40 disabled:shadow-none active:scale-95 transition cursor-pointer"
				>
					<span class="font-tech text-sm font-extrabold tracking-wider uppercase">Exportera GeoJSON</span>
					<span class="font-mono text-[9px] font-bold text-slate-900/80">QGIS • ArcGIS • kartor</span>
				</button>
				<button
					type="button"
					onclick={() => onExport('csv')}
					disabled={plots.length === 0}
					class="h-13 bg-surface-variant hover:bg-surface-bright border border-white/15 text-white rounded-xl flex flex-col items-center justify-center leading-tight disabled:opacity-40 active:scale-95 transition cursor-pointer"
				>
					<span class="font-tech text-sm font-extrabold tracking-wider uppercase">Exportera CSV</span>
					<span class="font-mono text-[9px] text-slate-400">Excel • Numbers (sv)</span>
				</button>
			</div>
			{#if unlocatedCount > 0}
				<p class="font-mono text-[10px] text-slate-500 text-center">
					{unlocatedCount} yta/ytor utan GPS exporteras utan geometri (GeoJSON) och med tomma koordinater (CSV).
				</p>
			{/if}
		</footer>
	</div>
</div>
