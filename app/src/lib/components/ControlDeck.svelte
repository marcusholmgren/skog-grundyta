<script lang="ts">
	import type { BafFactor } from '#lib/types.ts';

	interface Props {
		basalArea: number;
		treeCount: number;
		tallCount: number;
		granCount: number;
		baf: BafFactor;
		onCountTree: () => void;
		onUndo: () => void;
		onFinishSweep: () => void;
	}

	let {
		basalArea,
		treeCount,
		tallCount,
		granCount,
		baf,
		onCountTree,
		onUndo,
		onFinishSweep
	}: Props = $props();

	let estimatedVolume = $derived(Math.round(basalArea * 7.7));
</script>

<footer
	class="relative z-20 pb-4 px-3.5 flex flex-col gap-2"
	data-purpose="thumb-control-deck"
>
	<!-- Primary Live Measurement Display Card (Grundyta / Basal Area) -->
	<section
		class="hud-backdrop bg-nordic-panel border border-nordic-border rounded-2xl p-3 shadow-2xl relative overflow-hidden"
		data-purpose="metrics-summary"
	>
		<!-- Ambient corner flare -->
		<div
			class="absolute -right-8 -top-8 w-24 h-24 bg-amber-500/10 rounded-full blur-xl pointer-events-none"
		></div>

		<div class="flex items-stretch justify-between divide-x divide-white/10">
			<!-- Primary Metric: Grundyta / Basal Area in m²/ha -->
			<div class="flex-1 pr-3 flex flex-col justify-center">
				<div class="flex items-center gap-1.5 text-slate-400 mb-0.5">
					<span class="text-[10px] font-bold tracking-wider uppercase font-tech">
						GRUNDYTA (BASAL AREA)
					</span>
				</div>
				<div class="flex items-baseline gap-1.5">
					<span
						class="font-mono text-3xl font-extrabold tracking-tight text-white drop-shadow-md tabular-nums"
					>
						{basalArea.toFixed(1)}
					</span>
					<span class="font-mono text-sm font-semibold text-amber-450">m²/ha</span>
				</div>
			</div>

			<!-- Secondary Metrics: Tree Count & Estimated Timber Volume -->
			<div class="flex-1 pl-3 flex flex-col justify-between py-0.5 gap-1.5">
				<div class="flex justify-between items-center text-xs gap-1">
					<span class="text-slate-400 font-medium text-[11px]">Räknade träd:</span>
					<span
						class="font-mono font-bold text-white text-sm bg-slate-800/80 px-1.5 py-0.5 rounded border border-white/10 tabular-nums whitespace-nowrap"
					>
						{treeCount}
						<span class="text-[10px] text-slate-400 font-normal">
							({tallCount} T / {granCount} G)
						</span>
					</span>
				</div>
				<div class="flex justify-between items-center text-xs pt-1 border-t border-white/5">
					<span class="text-slate-400 font-medium text-[11px]">Est. förråd:</span>
					<span class="font-mono font-bold text-emerald-400 text-xs tabular-nums">
						~{estimatedVolume} m³sk/ha
					</span>
				</div>
			</div>
		</div>
	</section>

	<!-- Thumb-Optimized Action Buttons Row (Glove Friendly, High Contrast) -->
	<section class="grid grid-cols-12 gap-2 items-center" data-purpose="action-buttons">
		<!-- Undo Button (-1) -->
		<button
			type="button"
			onclick={onUndo}
			disabled={treeCount === 0}
			aria-label="Ångra senast räknat träd"
			class="col-span-3 h-14 hud-backdrop bg-slate-900/90 border border-slate-700/80 hover:border-slate-500 disabled:opacity-40 disabled:pointer-events-none rounded-2xl flex flex-col items-center justify-center gap-0.5 text-slate-300 active:scale-95 transition shadow-lg cursor-pointer"
		>
			<svg
				class="w-5 h-5 text-slate-400"
				fill="none"
				stroke="currentColor"
				stroke-linecap="round"
				stroke-linejoin="round"
				stroke-width="2.2"
				viewBox="0 0 24 24"
			>
				<path d="M3 7v6h6"></path>
				<path d="M21 17a9 9 0 00-9-9 9 9 0 00-6 2.3L3 13"></path>
			</svg>
			<span class="font-mono text-[10px] font-bold tracking-tight tabular-nums">
				Undo (-1)
			</span>
		</button>

		<!-- Large "+ Count Tree" Trigger -->
		<button
			type="button"
			onclick={onCountTree}
			aria-label="Räkna in träd i provyta"
			class="col-span-6 h-16 bg-gradient-to-b from-amber-450 to-amber-550 border-t border-amber-300 text-slate-950 rounded-2xl flex items-center justify-center gap-2 shadow-tactile shadow-glow-amber active:translate-y-1 active:shadow-none transition-all cursor-pointer"
		>
			<div class="w-8 h-8 rounded-full bg-slate-950/20 flex items-center justify-center shrink-0">
				<svg
					class="w-5 h-5 text-slate-950 stroke-[3]"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
				>
					<line x1="12" x2="12" y1="5" y2="19"></line>
					<line x1="5" x2="19" y1="12" y2="12"></line>
				</svg>
			</div>
			<div class="flex flex-col text-left leading-none">
				<span class="font-tech text-[15px] font-extrabold tracking-wider uppercase text-slate-950">
					+ Count Tree
				</span>
				<span class="font-mono text-[9px] font-bold text-slate-900/80 tracking-tight mt-0.5 tabular-nums">
					+{baf.toFixed(1)} m²/ha BAF
				</span>
			</div>
		</button>

		<!-- Finish Sweep CTA Button -->
		<button
			type="button"
			onclick={onFinishSweep}
			aria-label="Avsluta svep och visa resultat"
			class="col-span-3 h-14 hud-backdrop bg-emerald-950/75 border border-emerald-500/50 hover:bg-emerald-900/80 text-emerald-400 rounded-2xl flex flex-col items-center justify-center gap-0.5 active:scale-95 transition shadow-lg cursor-pointer"
		>
			<svg
				class="w-5 h-5 text-emerald-400 stroke-[2.5]"
				fill="none"
				stroke="currentColor"
				viewBox="0 0 24 24"
			>
				<polyline points="20 6 9 17 4 12"></polyline>
			</svg>
			<span class="font-mono text-[10px] font-bold tracking-tight text-white">
				Finish Sweep
			</span>
		</button>
	</section>

	<!-- PWA Offline & Diagnostic Status Footer -->
	<div
		class="flex items-center justify-between px-1 text-[10px] font-mono text-slate-400"
		data-purpose="diagnostic-bar"
	>
		<div class="flex items-center gap-1.5">
			<span class="inline-block w-1.5 h-1.5 rounded-sm bg-amber-450"></span>
			<span>BESTÅND 3A <span class="text-slate-600">•</span> PROVYTA #4</span>
		</div>
		<div class="flex items-center gap-2">
			<div class="flex items-center gap-1 text-slate-300">
				<svg class="w-3 h-3 text-emerald-400" fill="currentColor" viewBox="0 0 24 24">
					<path
						d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"
					></path>
				</svg>
				<span>Lokal lagring</span>
			</div>
			<span class="text-slate-600">•</span>
			<span class="font-semibold text-slate-300 tabular-nums">84%</span>
		</div>
	</div>
</footer>
