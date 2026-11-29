<script lang="ts">
	import type { BafFactor, GpsFix, Species } from '#lib/types.ts';

	interface Props {
		gps: GpsFix;
		tiltDegrees?: number;
		species: Species;
		baf: BafFactor;
		onSpeciesChange: (species: Species) => void;
		onBafChange: (baf: BafFactor) => void;
		onCalibrate: () => void;
		/** When false, the calibration button shows a subtle attention marker. */
		isCalibrated?: boolean;
	}

	let {
		gps,
		tiltDegrees = 0.2,
		species,
		baf,
		onSpeciesChange,
		onBafChange,
		onCalibrate,
		isCalibrated = true
	}: Props = $props();

	let isLevel = $derived(Math.abs(tiltDegrees) <= 1.5);
</script>

<header
	class="relative z-20 pt-2.5 px-3.5 pb-1.5 flex flex-col gap-2"
	data-purpose="top-navigation-status"
>
	<!-- Topmost Row: GPS Coordinate Fix, Tilt Indicator & Calibration Button -->
	<div class="flex items-center justify-between gap-2 w-full">
		<!-- GPS Status Pill -->
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border px-2.5 py-1 rounded-full flex items-center gap-2 shadow-lg min-w-0"
			data-purpose="gps-status"
		>
			<span class="relative flex h-2 w-2 shrink-0">
				<span
					class="animate-ping-slow absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"
				></span>
				<span
					class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 shadow-glow-emerald"
				></span>
			</span>
			<span class="font-mono text-[11px] font-semibold tracking-tight text-emerald-400 tabular-nums truncate">
				GPS ±{gps.accuracyMeters}m
				<span class="text-slate-400 font-normal">• {gps.lat.toFixed(2)}°N</span>
			</span>
		</div>

		<!-- Tilt Indicator + Calibration Trigger -->
		<div class="flex items-center gap-1.5 shrink-0">
			<div
				class="hud-backdrop bg-nordic-panel border border-nordic-border px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-lg"
				data-purpose="tilt-status"
			>
				<svg
					class="w-3.5 h-3.5 {isLevel ? 'text-emerald-400' : 'text-amber-450'}"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2.2"
					viewBox="0 0 24 24"
				>
					<circle cx="12" cy="12" r="10"></circle>
					<circle cx="12" cy="12" fill="currentColor" r="3"></circle>
					<line x1="2" x2="6" y1="12" y2="12"></line>
					<line x1="18" x2="22" y1="12" y2="12"></line>
				</svg>
				<span class="font-mono text-[11px] font-bold text-slate-200 tracking-tight tabular-nums">
					{tiltDegrees.toFixed(1)}°
				</span>
				{#if isLevel}
					<span
						class="text-[9px] font-mono text-emerald-400 font-bold bg-emerald-950/60 border border-emerald-500/40 px-1 rounded"
					>
						LEVEL
					</span>
				{/if}
			</div>

			<button
				type="button"
				onclick={onCalibrate}
				aria-label={isCalibrated ? 'Kalibrera relaskop (A4)' : 'Kalibrera relaskop (A4) – ej kalibrerat'}
				title={isCalibrated ? 'Kalibrera optisk bredd (A4)' : 'Ej kalibrerat – använder standard-FOV'}
				class="relative hud-backdrop bg-nordic-panel border {isCalibrated
					? 'border-nordic-border'
					: 'border-amber-450/50'} hover:border-amber-450/60 px-2.5 py-1 rounded-full flex items-center gap-1 text-slate-200 hover:text-amber-450 transition active:scale-95 shadow-lg cursor-pointer"
			>
				<svg
					class="w-3.5 h-3.5 text-amber-450"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					viewBox="0 0 24 24"
				>
					<circle cx="12" cy="12" r="3"></circle>
					<path
						d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
					></path>
				</svg>
				<span class="font-mono text-[10px] font-bold tracking-wider uppercase">KAL</span>
				{#if !isCalibrated}
					<span class="absolute -top-0.5 -right-0.5 flex h-2 w-2" aria-hidden="true">
						<span
							class="animate-ping-slow absolute inline-flex h-full w-full rounded-full bg-amber-450 opacity-75"
						></span>
						<span class="relative inline-flex h-2 w-2 rounded-full bg-amber-450"></span>
					</span>
				{/if}
			</button>
		</div>
	</div>

	<!-- Second Row: Species Filter & Relascope Factor (BAF) Selectors -->
	<div class="flex items-center justify-between gap-2" data-purpose="measurement-parameters">
		<!-- Species Toggle (Tall / Gran) -->
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border p-1 rounded-xl flex items-center gap-1 flex-1 shadow-md"
			role="group"
			aria-label="Trädslag"
		>
			<button
				type="button"
				onclick={() => onSpeciesChange('tall')}
				aria-pressed={species === 'tall'}
				class="flex-1 py-1.5 px-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer {species ===
				'tall'
					? 'bg-amber-450/95 text-slate-950 shadow-sm'
					: 'text-slate-300 hover:text-white font-medium'}"
			>
				<svg class="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
					<path d="M10 2L3 14h5v4h4v-4h5L10 2z"></path>
				</svg>
				<span class="tracking-wide uppercase">Tall</span>
			</button>

			<button
				type="button"
				onclick={() => onSpeciesChange('gran')}
				aria-pressed={species === 'gran'}
				class="flex-1 py-1.5 px-2.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer {species ===
				'gran'
					? 'bg-amber-450/95 text-slate-950 shadow-sm'
					: 'text-slate-300 hover:text-white font-medium'}"
			>
				<svg
					class="w-3.5 h-3.5 fill-none stroke-current stroke-2"
					viewBox="0 0 24 24"
				>
					<path d="M12 2L5 12h4l-3 7h12l-3-7h4L12 2z"></path>
				</svg>
				<span class="tracking-wide uppercase">Gran</span>
			</button>
		</div>

		<!-- Basal Area Factor (BAF 1 / BAF 2) -->
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border p-1 rounded-xl flex items-center gap-1 shadow-md"
			role="group"
			aria-label="Grundytefaktor"
		>
			<button
				type="button"
				onclick={() => onBafChange(1)}
				aria-pressed={baf === 1}
				class="py-1.5 px-2.5 rounded-lg font-mono text-xs tabular-nums transition active:scale-95 cursor-pointer {baf ===
				1
					? 'bg-white/20 text-white font-bold border border-white/25'
					: 'text-slate-400 hover:text-white font-medium border border-transparent'}"
			>
				BAF 1
			</button>
			<button
				type="button"
				onclick={() => onBafChange(2)}
				aria-pressed={baf === 2}
				class="py-1.5 px-2.5 rounded-lg font-mono text-xs tabular-nums transition active:scale-95 cursor-pointer {baf ===
				2
					? 'bg-white/20 text-white font-bold border border-white/25'
					: 'text-slate-400 hover:text-white font-medium border border-transparent'}"
			>
				BAF 2
			</button>
		</div>
	</div>
</header>
