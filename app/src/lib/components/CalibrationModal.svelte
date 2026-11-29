<script lang="ts">
	import { untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { CalibrationMethod } from '#lib/forestry/calibration.svelte.ts';
	import {
		A4_PORTRAIT_HEIGHT_MM,
		A4_PORTRAIT_WIDTH_MM,
		DEFAULT_LENS_FOV_DEG,
		MAX_LENS_FOV_DEG,
		MIN_LENS_FOV_DEG,
		a4PxFromLensFov,
		clampLensFov,
		lensFovFromA4,
		visibleHorizontalFovDeg,
		type ViewGeometry
	} from '#lib/forestry/optics.ts';

	interface Props {
		geometry: ViewGeometry;
		/** Currently applied lens FOV (long axis). */
		lensFovDeg: number;
		isCalibrated: boolean;
		calibratedAt: string | null;
		cameraLive: boolean;
		onSave: (lensFovDeg: number, method: CalibrationMethod) => void;
		onReset: () => void;
		onClose: () => void;
	}

	let {
		geometry,
		lensFovDeg,
		isCalibrated,
		calibratedAt,
		cameraLive,
		onSave,
		onReset,
		onClose
	}: Props = $props();

	/** Keep brackets fully on screen with a small margin. */
	const EDGE_MARGIN_PX = 8;

	// Bracket span limits follow from the allowed lens FOV range (wide lens ⇒ small A4).
	let minPx = $derived(a4PxFromLensFov(MAX_LENS_FOV_DEG, geometry));
	let maxPx = $derived(
		Math.min(a4PxFromLensFov(MIN_LENS_FOV_DEG, geometry), geometry.viewport.width - EDGE_MARGIN_PX)
	);

	const clampPx = (px: number): number => Math.min(maxPx, Math.max(minPx, px));

	// Candidate lens FOV (degrees) is the source of truth so viewport/frame changes re-project cleanly.
	let candidateFov = $state(untrack(() => clampLensFov(lensFovDeg)));
	let method = $state<CalibrationMethod>('a4');

	let spanPx = $derived(clampPx(a4PxFromLensFov(candidateFov, geometry)));
	let visibleFov = $derived(visibleHorizontalFovDeg(candidateFov, geometry));
	let leftX = $derived(geometry.viewport.width / 2 - spanPx / 2);
	let rightX = $derived(geometry.viewport.width / 2 + spanPx / 2);
	let ghostHeightPx = $derived((spanPx * A4_PORTRAIT_HEIGHT_MM) / A4_PORTRAIT_WIDTH_MM);
	let changed = $derived(Math.abs(candidateFov - lensFovDeg) > 0.05);

	let lastCalibratedLabel = $derived.by(() => {
		if (!calibratedAt) return null;
		const d = new Date(calibratedAt);
		return d.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' });
	});

	function nudge(deltaPx: number) {
		const nextPx = clampPx(spanPx + deltaPx);
		candidateFov = clampLensFov(lensFovFromA4(nextPx, geometry));
		method = 'a4';
	}

	function handleSlider(event: Event & { currentTarget: HTMLInputElement }) {
		const nextPx = clampPx(event.currentTarget.valueAsNumber);
		candidateFov = clampLensFov(lensFovFromA4(nextPx, geometry));
		method = 'a4';
	}

	function handleManualFov(event: Event & { currentTarget: HTMLInputElement }) {
		const value = event.currentTarget.valueAsNumber;
		if (!Number.isFinite(value)) {
			event.currentTarget.value = candidateFov.toFixed(1);
			return;
		}
		candidateFov = clampLensFov(value);
		method = 'manual';
		// Reflect clamping (e.g. typed 120 → 90.0) back into the field.
		event.currentTarget.value = candidateFov.toFixed(1);
	}

	function handleReset() {
		onReset();
		candidateFov = DEFAULT_LENS_FOV_DEG;
		method = 'a4';
	}

	function handleSave() {
		onSave(candidateFov, method);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.preventDefault();
			onClose();
		}
	}

	const focusOnMount: Attachment<HTMLElement> = (node) => {
		node.focus();
	};
</script>

<div
	class="absolute inset-0 z-50 flex flex-col justify-between outline-none"
	role="dialog"
	aria-modal="true"
	aria-labelledby="calibration-title"
	aria-describedby="calibration-instructions"
	tabindex="-1"
	onkeydown={handleKeydown}
	{@attach focusOnMount}
>
	<!-- Calibration Brackets Layer (aligned to the live feed's horizontal center) -->
	<div class="absolute inset-0 pointer-events-none" aria-hidden="true">
		<!-- Ghost A4 portrait outline for orientation -->
		<div
			class="absolute top-1/2 -translate-y-1/2 border border-dashed border-amber-450/35 bg-amber-450/[0.04] rounded-[2px]"
			style:left="{leftX}px"
			style:width="{spanPx}px"
			style:height="{ghostHeightPx}px"
		></div>

		{#each [leftX, rightX] as x, i (i)}
			<div class="absolute top-0 bottom-0 -translate-x-1/2 flex flex-col items-center" style:left="{x}px">
				<div
					class="w-[1.5px] flex-1 bg-gradient-to-b from-amber-450/0 via-amber-450 to-amber-450/0 reticle-glow"
				></div>
			</div>
			<!-- Bracket caps around the sheet edges -->
			<div
				class="absolute top-1/2 h-10 w-2.5 border-y-2 border-amber-450 {i === 0
					? 'border-l-2 rounded-l-sm'
					: 'border-r-2 -translate-x-full rounded-r-sm'}"
				style:left="{x}px"
				style:margin-top="{-ghostHeightPx / 2 - 20}px"
			></div>
			<div
				class="absolute top-1/2 h-10 w-2.5 border-y-2 border-amber-450 {i === 0
					? 'border-l-2 rounded-l-sm'
					: 'border-r-2 -translate-x-full rounded-r-sm'}"
				style:left="{x}px"
				style:margin-top="{ghostHeightPx / 2 - 20}px"
			></div>
		{/each}

		<!-- Dimension line -->
		<div
			class="absolute top-1/2 flex items-center -translate-y-1/2"
			style:left="{leftX}px"
			style:width="{spanPx}px"
		>
			<div class="flex-1 h-px bg-amber-450/70"></div>
			<span
				class="mx-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-amber-450/40 font-mono text-[10px] font-bold text-amber-450 tabular-nums whitespace-nowrap"
			>
				210 mm
			</span>
			<div class="flex-1 h-px bg-amber-450/70"></div>
		</div>
	</div>

	<!-- Instructions -->
	<header class="relative px-3.5 pt-[max(0.75rem,env(safe-area-inset-top))]">
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border rounded-2xl px-3.5 py-3 shadow-xl flex flex-col gap-2"
		>
			<div class="flex items-center justify-between gap-2">
				<div class="flex items-center gap-2">
					<span class="w-2 h-2 rounded-full bg-amber-450 shadow-glow-amber"></span>
					<h2
						id="calibration-title"
						class="font-tech text-sm font-bold tracking-wider uppercase text-white"
					>
						A4-kalibrering
					</h2>
				</div>
				<button
					type="button"
					onclick={onClose}
					aria-label="Stäng kalibrering"
					class="px-2.5 py-1 rounded-xl bg-surface-variant/80 text-xs font-mono text-slate-200 hover:text-amber-450 transition active:scale-95 cursor-pointer"
				>
					Stäng
				</button>
			</div>
			<p id="calibration-instructions" class="text-[12px] leading-snug text-slate-200">
				Håll ett stående A4-papper (21 cm brett) exakt 1,0 meter framför kameran och justera linjerna
				mot papprets ytterkanter.
			</p>
			<div class="flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-slate-400">
				<span class="bg-surface-variant/80 px-2 py-0.5 rounded-full text-white tabular-nums">
					1,0 m
				</span>
				<span class="bg-surface-variant/80 px-2 py-0.5 rounded-full text-white tabular-nums">
					210 × 297 mm
				</span>
				{#if lastCalibratedLabel}
					<span class="text-emerald-400/90">Senast: {lastCalibratedLabel}</span>
				{:else if !isCalibrated}
					<span class="text-amber-300/90">Ej kalibrerad – standard {DEFAULT_LENS_FOV_DEG}°</span>
				{/if}
			</div>
			{#if !cameraLive}
				<p
					class="text-[11px] font-mono text-amber-300 bg-amber-450/10 border border-amber-450/30 rounded-lg px-2 py-1"
				>
					Ingen live-kamera – endast manuell FOV är meningsfull i simulerat läge.
				</p>
			{/if}
		</div>
	</header>

	<!-- Controls -->
	<footer class="relative px-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border rounded-2xl p-3 shadow-2xl flex flex-col gap-2.5"
		>
			<!-- Readouts -->
			<div class="grid grid-cols-3 gap-2 font-mono tabular-nums">
				<div class="flex flex-col leading-tight">
					<span class="text-[9px] uppercase tracking-wider text-slate-400">A4-bredd</span>
					<span class="text-sm font-bold text-white">{spanPx.toFixed(1)} px</span>
				</div>
				<div class="flex flex-col leading-tight">
					<span class="text-[9px] uppercase tracking-wider text-slate-400">Lins-FOV</span>
					<span class="text-sm font-bold text-amber-450">{candidateFov.toFixed(1)}°</span>
				</div>
				<div class="flex flex-col leading-tight text-right">
					<span class="text-[9px] uppercase tracking-wider text-slate-400">Synligt</span>
					<span class="text-sm font-bold text-slate-200">{visibleFov.toFixed(1)}°</span>
				</div>
			</div>

			<!-- Fine tune -->
			<div class="grid grid-cols-12 gap-2 items-center">
				<button
					type="button"
					onclick={() => nudge(-1)}
					disabled={spanPx <= minPx}
					aria-label="Minska avståndet mellan linjerna med 1 pixel"
					class="col-span-3 h-12 bg-surface-variant hover:bg-surface-bright disabled:opacity-40 text-white rounded-xl flex items-center justify-center font-mono text-sm font-bold active:scale-95 transition cursor-pointer tabular-nums"
				>
					−1px
				</button>
				<input
					type="range"
					min={minPx}
					max={maxPx}
					step="0.5"
					value={spanPx}
					oninput={handleSlider}
					aria-label="Avstånd mellan kalibreringslinjerna"
					aria-valuetext="{spanPx.toFixed(1)} pixlar, {candidateFov.toFixed(1)} grader"
					class="col-span-6 w-full h-1.5 accent-amber-450 cursor-pointer"
				/>
				<button
					type="button"
					onclick={() => nudge(1)}
					disabled={spanPx >= maxPx}
					aria-label="Öka avståndet mellan linjerna med 1 pixel"
					class="col-span-3 h-12 bg-surface-variant hover:bg-surface-bright disabled:opacity-40 text-white rounded-xl flex items-center justify-center font-mono text-sm font-bold active:scale-95 transition cursor-pointer tabular-nums"
				>
					+1px
				</button>
			</div>

			<!-- Advanced: manual FOV override -->
			<div
				class="flex items-center justify-between gap-2 bg-surface-container-lowest/80 border border-white/10 rounded-xl px-3 py-1.5"
			>
				<label for="manual-fov" class="flex flex-col leading-tight">
					<span class="text-[10px] font-mono uppercase tracking-wider text-slate-300">
						Manuell FOV (avancerat)
					</span>
					<span class="text-[9px] font-mono text-slate-500">
						Linsens horisontella synfält, {MIN_LENS_FOV_DEG}–{MAX_LENS_FOV_DEG}°
					</span>
				</label>
				<div class="flex items-center gap-1">
					<input
						id="manual-fov"
						type="number"
						inputmode="decimal"
						min={MIN_LENS_FOV_DEG}
						max={MAX_LENS_FOV_DEG}
						step="0.1"
						value={candidateFov.toFixed(1)}
						onchange={handleManualFov}
						class="w-20 h-9 rounded-lg bg-slate-950/80 border border-white/15 focus:border-amber-450 focus:ring-amber-450 text-right font-mono text-sm font-bold text-white tabular-nums px-2"
					/>
					<span class="font-mono text-xs text-slate-400">°</span>
				</div>
			</div>

			<!-- Actions -->
			<div class="grid grid-cols-12 gap-2 pt-0.5">
				<button
					type="button"
					onclick={handleReset}
					class="col-span-4 h-12 bg-surface-container hover:bg-surface-variant border border-white/10 text-slate-200 rounded-xl flex flex-col items-center justify-center font-mono text-xs font-semibold active:scale-95 transition cursor-pointer leading-tight"
				>
					Återställ
					<span class="text-[9px] text-slate-400 font-normal tabular-nums">
						{DEFAULT_LENS_FOV_DEG}° standard
					</span>
				</button>
				<button
					type="button"
					onclick={handleSave}
					class="col-span-8 h-12 bg-gradient-to-b from-amber-450 to-amber-550 border-t border-amber-300 text-slate-950 rounded-xl flex items-center justify-between px-4 shadow-glow-amber active:scale-98 transition cursor-pointer"
				>
					<span class="flex flex-col text-left leading-tight">
						<span class="font-tech text-sm font-extrabold tracking-wider uppercase">
							Spara kalibrering
						</span>
						<span class="font-mono text-[10px] font-bold text-slate-900/80 tabular-nums">
							FOV {candidateFov.toFixed(1)}°{changed ? '' : ' • oförändrad'}
						</span>
					</span>
					<svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
						<polyline points="20 6 9 17 4 12"></polyline>
					</svg>
				</button>
			</div>
		</div>
	</footer>
</div>
