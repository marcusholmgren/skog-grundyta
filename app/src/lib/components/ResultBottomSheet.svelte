<script lang="ts">
	import { evaluateThinning } from '#lib/forestry/thinning.ts';
	import { THINNING_STATUS_STYLES } from '#lib/forestry/thinningStyles.ts';
	import type { GpsReading } from '#lib/sensors/geolocation.svelte.ts';
	import type { BafFactor, SavePlotInput, Species } from '#lib/types.ts';

	const NOTE_MAX_LENGTH = 140;

	interface Props {
		open: boolean;
		basalArea: number;
		treeCount: number;
		species: Species;
		baf: BafFactor;
		sweepAngle: number;
		gps: GpsReading;
		onNewMeasurement: () => void;
		/** Resolves `true` once the plot is stored; the sheet then clears the note. */
		onSavePlot: (input: SavePlotInput) => Promise<boolean>;
		onClose: () => void;
	}

	let {
		open,
		basalArea,
		treeCount,
		species,
		baf,
		sweepAngle,
		gps,
		onNewMeasurement,
		onSavePlot,
		onClose
	}: Props = $props();

	let dominantHeight = $state(15.5);
	let note = $state('');
	let saving = $state(false);

	let gpsLabel = $derived.by(() => {
		if (gps.status === 'active' && gps.latitude !== null && gps.longitude !== null) {
			return `${gps.latitude.toFixed(4)}°N, ${gps.longitude.toFixed(4)}°E`;
		}
		if (gps.status === 'initializing') return 'Söker GPS…';
		if (gps.status === 'denied') return 'GPS nekad';
		return 'Ingen GPS';
	});
	let saveSubtitle = $derived(
		gps.status === 'active' && gps.accuracyM !== null
			? `Offline • GPS ±${Math.round(gps.accuracyM)} m`
			: 'Offline • utan GPS-position'
	);

	let assessment = $derived(
		evaluateThinning({
			species,
			dominantHeightM: dominantHeight,
			basalArea
		})
	);

	let statusStyle = $derived(THINNING_STATUS_STYLES[assessment.status]);
	let estimatedVolume = $derived(Math.round(basalArea * (dominantHeight * 0.49)));

	let targetPercent = $derived(
		Math.min(100, Math.max(0, (assessment.targetBasalArea / assessment.gaugeScaleMax) * 100))
	);
	let approachingStartPercent = $derived(
		Math.min(
			100,
			Math.max(0, ((assessment.maxBasalArea - 2.0) / assessment.gaugeScaleMax) * 100)
		)
	);
	let limitPercent = $derived(
		Math.min(100, Math.max(0, (assessment.maxBasalArea / assessment.gaugeScaleMax) * 100))
	);
	let needlePercent = $derived(
		Math.min(100, Math.max(0, (assessment.measuredBasalArea / assessment.gaugeScaleMax) * 100))
	);

	function adjustHeight(delta: number) {
		const next = Math.min(35, Math.max(5, +(dominantHeight + delta).toFixed(1)));
		dominantHeight = next;
	}

	async function handleSave() {
		if (saving) return;
		saving = true;
		try {
			const ok = await onSavePlot({
				dominantHeightM: dominantHeight,
				assessment,
				note: note.trim().slice(0, NOTE_MAX_LENGTH)
			});
			if (ok) note = '';
		} finally {
			saving = false;
		}
	}
</script>

{#if open}
	<!-- Backdrop -->
	<div
		class="absolute inset-0 z-40 bg-slate-950/70 backdrop-blur-sm flex items-end justify-center"
		role="dialog"
		aria-modal="true"
		aria-labelledby="result-sheet-title"
	>
		<!-- Slide-up Tactical Telemetry Sheet -->
		<div
			class="w-full max-h-[90dvh] overflow-y-auto bg-surface-container-lowest/95 backdrop-blur-2xl border-t border-white/15 rounded-t-3xl shadow-2xl p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-3.5 text-on-surface"
		>
			<!-- Drag Handle & Header -->
			<div class="flex flex-col items-center gap-2 w-full">
				<button
					type="button"
					onclick={onClose}
					aria-label="Stäng resultatpanel"
					class="w-12 h-1.5 rounded-full bg-slate-600/70 hover:bg-slate-400 transition cursor-pointer"
				></button>

				<div class="flex items-center justify-between w-full">
					<div class="flex items-center gap-2">
						<span class="w-2.5 h-2.5 rounded-full bg-secondary shadow-glow-emerald"></span>
						<h2 id="result-sheet-title" class="text-lg font-semibold tracking-tight text-white">
							Provytans resultat
						</h2>
					</div>
					<button
						type="button"
						onclick={onClose}
						aria-label="Tillbaka till mätning"
						class="px-2.5 py-1 rounded-xl bg-surface-variant/80 text-xs font-mono text-slate-200 hover:text-amber-450 transition active:scale-95 cursor-pointer"
					>
						Stäng
					</button>
				</div>

				<!-- Telemetry Metadata Pill Bar -->
				<div
					class="flex items-center gap-1.5 overflow-x-auto w-full py-0.5 text-[10px] font-mono text-slate-300"
				>
					<span class="bg-surface-variant/80 px-2 py-0.5 rounded-full text-white uppercase">
						{species === 'tall' ? 'TALL (PINE)' : 'GRAN (SPRUCE)'}
					</span>
					<span class="text-slate-600">•</span>
					<span class="bg-surface-variant/80 px-2 py-0.5 rounded-full text-white tabular-nums">
						BAF {baf}.0
					</span>
					<span class="text-slate-600">•</span>
					<span
						class="bg-secondary/15 text-secondary px-2 py-0.5 rounded-full tabular-nums whitespace-nowrap"
					>
						{Math.round(sweepAngle)}° SVEP
					</span>
					<span class="text-slate-600">•</span>
					<span class="text-slate-400 tabular-nums whitespace-nowrap">
						{gpsLabel}
					</span>
				</div>
			</div>

			<!-- Section 1: Measured Basal Area Summary Card -->
			<section class="bg-surface-container border border-white/10 rounded-xl p-3.5 shadow-md flex flex-col gap-2">
				<div class="flex items-center justify-between">
					<span class="font-mono text-[10px] uppercase tracking-wider text-slate-400">
						Uppmätt Grundyta
					</span>
					<span class="font-mono text-[10px] px-2 py-0.5 rounded bg-surface-variant text-slate-300 tabular-nums">
						Lutning: +1.4° kompenserad
					</span>
				</div>

				<div class="flex items-baseline justify-between">
					<div class="flex items-baseline gap-1.5">
						<span class="font-mono text-3xl font-bold text-primary-container tabular-nums">
							{basalArea.toFixed(1)}
						</span>
						<span class="font-mono text-base font-semibold text-primary-container">m²/ha</span>
					</div>
					<div class="text-right flex flex-col">
						<span class="font-mono text-base font-semibold text-white tabular-nums">
							{treeCount} träd
						</span>
						<span class="font-mono text-[10px] text-slate-400">Räknade i provyta</span>
					</div>
				</div>

				<div
					class="flex items-center justify-between bg-surface-container-high/70 px-2.5 py-1.5 rounded-lg"
				>
					<span class="text-xs text-slate-300">Estimerat virkesförråd</span>
					<span class="font-mono text-xs text-secondary font-bold tabular-nums">
						~{estimatedVolume} m³sk/ha
					</span>
				</div>
			</section>

			<!-- Section 2: Dominant Height Slider & Stepper (Default 15.5 m, 0.5 m increments) -->
			<section class="bg-surface-container border border-white/10 rounded-xl p-3.5 shadow-md flex flex-col gap-2.5">
				<div class="flex items-center justify-between">
					<label
						for="dominant-height-slider"
						class="font-mono text-[10px] uppercase tracking-wider text-slate-400"
					>
						Övre höjd (H100 / Hg)
					</label>
					<span class="font-mono text-[10px] text-slate-400 tabular-nums">
						SI {species === 'tall' ? 'T24' : 'G26'} • Steg 0.5 m
					</span>
				</div>

				<div class="grid grid-cols-12 gap-2 items-center">
					<button
						type="button"
						onclick={() => adjustHeight(-0.5)}
						disabled={dominantHeight <= 5}
						class="col-span-3 h-11 bg-surface-variant hover:bg-surface-bright disabled:opacity-40 text-white rounded-lg flex items-center justify-center font-mono text-base font-semibold active:scale-95 transition cursor-pointer tabular-nums"
					>
						-0.5
					</button>

					<div
						class="col-span-6 h-11 bg-surface-container-lowest border border-white/10 rounded-lg flex items-center justify-center gap-1 shadow-inner"
					>
						<span class="font-mono text-2xl font-bold text-white tabular-nums">
							{dominantHeight.toFixed(1)}
						</span>
						<span class="font-mono text-xs text-slate-400">m</span>
					</div>

					<button
						type="button"
						onclick={() => adjustHeight(0.5)}
						disabled={dominantHeight >= 35}
						class="col-span-3 h-11 bg-surface-variant hover:bg-surface-bright disabled:opacity-40 text-white rounded-lg flex items-center justify-center font-mono text-base font-semibold active:scale-95 transition cursor-pointer tabular-nums"
					>
						+0.5
					</button>
				</div>

				<input
					id="dominant-height-slider"
					type="range"
					min="5"
					max="35"
					step="0.5"
					bind:value={dominantHeight}
					class="w-full accent-amber-450 cursor-pointer h-1.5 bg-surface-container-lowest rounded-lg"
				/>
			</section>

			<!-- Section 3: Live Thinning Status Banner & Gallringsmall Gauge -->
			<section class="bg-surface-container border border-white/10 rounded-xl p-3.5 shadow-md flex flex-col gap-2.5">
				<div class="flex items-start gap-2.5 p-2.5 rounded-lg border {statusStyle.box}">
					<span class="w-2.5 h-2.5 mt-1 rounded-full shrink-0 {statusStyle.dot}"></span>
					<div class="flex flex-col gap-1 min-w-0">
						<div class="flex items-center justify-between gap-2 flex-wrap">
							<span class="font-mono text-xs uppercase font-bold {statusStyle.title}">
								{assessment.badgeText}
							</span>
							{#if assessment.recommendedRemovalM2 > 0}
								<span
									class="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-950/60 text-white tabular-nums"
								>
									Uttag ~{assessment.recommendedRemovalPercent}% ({assessment.recommendedRemovalM2.toFixed(1)} m²/ha)
								</span>
							{/if}
						</div>
						<p class="text-xs leading-relaxed text-slate-200 tabular-nums">
							{assessment.recommendationText}
						</p>
					</div>
				</div>

				<!-- Gallringsmall Gauge Bar (0 to assessment.gaugeScaleMax m²/ha) -->
				<div class="flex flex-col gap-1.5 w-full pt-1">
					<div class="relative w-full h-6 flex items-center">
						<div class="w-full h-2.5 rounded-full flex overflow-hidden bg-surface-container-lowest">
							<div
								class="h-full bg-emerald-500/35 transition-[width] duration-200"
								style:width="{approachingStartPercent}%"
							></div>
							<div
								class="h-full bg-amber-400/40 transition-[width] duration-200"
								style:width="{Math.max(0, limitPercent - approachingStartPercent)}%"
							></div>
							<div
								class="h-full bg-orange-500/45 transition-[width] duration-200"
								style:width="{Math.max(0, 100 - limitPercent)}%"
							></div>
						</div>

						<!-- 1. Target Post-Thinning Marker (G_target) -->
						<div
							class="absolute top-0 bottom-0 w-0.5 bg-emerald-400 pointer-events-none transition-[left] duration-200"
							style:left="{targetPercent}%"
							title="Målgrundyta {assessment.targetBasalArea.toFixed(1)} m²/ha"
						></div>

						<!-- 2. Upper Thinning Threshold Marker (G_max) -->
						<div
							class="absolute top-0 bottom-0 w-0.5 bg-slate-200 pointer-events-none transition-[left] duration-200"
							style:left="{limitPercent}%"
							title="Gallringsgräns {assessment.maxBasalArea.toFixed(1)} m²/ha"
						></div>

						<!-- 3. Current Measured Basal Area Needle (G) -->
						<div
							class="absolute -top-0.5 bottom-0 flex flex-col items-center -translate-x-1/2 pointer-events-none transition-[left] duration-200"
							style:left="{needlePercent}%"
						>
							<span class="w-3 h-3 rounded-full {statusStyle.needle}"></span>
							<div class="w-0.5 h-3 {statusStyle.needle}"></div>
						</div>
					</div>

					<div class="flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
						<span>0</span>
						<span class="text-emerald-400">
							Mål {assessment.targetBasalArea.toFixed(1)}
						</span>
						<span class="text-slate-200">
							Gräns {assessment.maxBasalArea.toFixed(1)}
						</span>
						<span class="{statusStyle.title} font-bold">
							Nu {assessment.measuredBasalArea.toFixed(1)}
						</span>
						<span>{assessment.gaugeScaleMax}</span>
					</div>
				</div>
			</section>

			<!-- Section 4: Optional Field Note -->
			<section class="flex flex-col gap-1">
				<div class="flex items-center justify-between">
					<label
						for="plot-note"
						class="font-mono text-[10px] uppercase tracking-wider text-slate-400"
					>
						Anteckning <span class="normal-case text-slate-500">(valfri)</span>
					</label>
					<span class="font-mono text-[10px] text-slate-500 tabular-nums">
						{note.length}/{NOTE_MAX_LENGTH}
					</span>
				</div>
				<input
					id="plot-note"
					type="text"
					bind:value={note}
					maxlength={NOTE_MAX_LENGTH}
					placeholder="T.ex. Sydsluttning, gallringsmoget"
					autocomplete="off"
					enterkeyhint="done"
					class="h-10 w-full rounded-lg bg-surface-container border border-white/10 focus:border-amber-450 focus:ring-amber-450 px-3 text-sm text-white placeholder:text-slate-500 select-text"
				/>
			</section>

			<!-- Section 5: Bottom Actions ("Ny mätning" / "Spara provyta") -->
			<footer class="grid grid-cols-12 gap-2 pt-1">
				<button
					type="button"
					onclick={onNewMeasurement}
					class="col-span-4 h-13 bg-surface-container hover:bg-surface-variant border border-white/10 text-slate-200 rounded-xl flex items-center justify-center font-mono text-xs font-semibold active:scale-95 transition cursor-pointer"
				>
					Ny mätning
				</button>

				<button
					type="button"
					onclick={handleSave}
					disabled={saving}
					class="col-span-8 disabled:opacity-60 h-13 bg-secondary-container hover:bg-secondary text-on-secondary-container rounded-xl flex items-center justify-between px-4 shadow-lg shadow-glow-emerald active:scale-98 transition cursor-pointer"
				>
					<div class="flex flex-col text-left leading-tight">
						<span class="text-sm font-bold tracking-tight">
							{saving ? 'Sparar…' : 'Spara provyta'}
						</span>
						<span class="font-mono text-[10px] opacity-80 tabular-nums">
							{saveSubtitle}
						</span>
					</div>
					<svg
						class="w-5 h-5"
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						viewBox="0 0 24 24"
					>
						<polyline points="20 6 9 17 4 12"></polyline>
					</svg>
				</button>
			</footer>
		</div>
	</div>
{/if}
