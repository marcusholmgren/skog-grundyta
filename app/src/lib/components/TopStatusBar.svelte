<script lang="ts">
	import type { GpsReading } from '#lib/sensors/geolocation.svelte.ts';
	import type { BafFactor, Species } from '#lib/types.ts';

	interface Props {
		gps: GpsReading;
		tiltDegrees?: number | null;
		species: Species;
		baf: BafFactor;
		onSpeciesChange: (species: Species) => void;
		onBafChange: (baf: BafFactor) => void;
		onCalibrate: () => void;
		/** When false, the calibration button shows a subtle attention marker. */
		isCalibrated?: boolean;
		savedPlotCount: number;
		onOpenSavedPlots: () => void;
		isOnline?: boolean;
		/** Service worker active: the app shell is cached and boots without signal. */
		isOfflineReady?: boolean;
	}

	let {
		gps,
		tiltDegrees = null,
		species,
		baf,
		onSpeciesChange,
		onBafChange,
		onCalibrate,
		isCalibrated = true,
		savedPlotCount,
		onOpenSavedPlots,
		isOnline = true,
		isOfflineReady = false
	}: Props = $props();

	let isLevel = $derived(tiltDegrees !== null && Math.abs(tiltDegrees) <= 1.5);

	/** A fix older than this is shown as stale (watch gone quiet, e.g. under canopy). */
	const STALE_AFTER_MS = 30_000;

	// Coarse clock so fix age updates without new GPS events.
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 5000);
		return () => clearInterval(id);
	});

	let fixAgeMs = $derived(gps.lastUpdatedAt === null ? null : Math.max(0, now - gps.lastUpdatedAt));
	let isStale = $derived(fixAgeMs !== null && fixAgeMs > STALE_AFTER_MS);

	type Tone = 'good' | 'fair' | 'poor' | 'searching' | 'off';
	let gpsTone = $derived.by((): Tone => {
		if (gps.status === 'active' && gps.accuracyM !== null) {
			if (isStale) return 'poor';
			return gps.accuracyM <= 5 ? 'good' : gps.accuracyM <= 15 ? 'fair' : 'poor';
		}
		return gps.status === 'initializing' ? 'searching' : 'off';
	});

	const TONE_CLASSES: Record<Tone, { dot: string; ping: string | null; text: string }> = {
		good: { dot: 'bg-emerald-500 shadow-glow-emerald', ping: 'bg-emerald-400', text: 'text-emerald-400' },
		fair: { dot: 'bg-amber-400', ping: 'bg-amber-300', text: 'text-amber-300' },
		poor: { dot: 'bg-orange-500', ping: null, text: 'text-orange-400' },
		searching: { dot: 'bg-amber-450', ping: 'bg-amber-450', text: 'text-amber-300' },
		off: { dot: 'bg-red-500', ping: null, text: 'text-red-300' }
	};
	let tone = $derived(TONE_CLASSES[gpsTone]);

	let staleLabel = $derived.by(() => {
		if (!isStale || fixAgeMs === null) return null;
		const s = Math.round(fixAgeMs / 1000);
		return s < 120 ? `${s} s` : `${Math.round(s / 60)} min`;
	});

	let gpsAriaLabel = $derived.by(() => {
		switch (gps.status) {
			case 'active':
				return `GPS-position, noggrannhet ${Math.round(gps.accuracyM ?? 0)} meter${staleLabel ? `, senast uppdaterad för ${staleLabel} sedan` : ''}`;
			case 'initializing':
				return 'Söker GPS-position';
			case 'denied':
				return 'Platsåtkomst nekad';
			case 'unavailable':
				return 'GPS-position saknas';
			default:
				return 'GPS-fel';
		}
	});
</script>

<header
	class="relative z-20 pt-2.5 px-3.5 pb-1.5 flex flex-col gap-2"
	data-purpose="top-navigation-status"
>
	<!-- Topmost Row: GPS Coordinate Fix, Tilt Indicator & Calibration Button -->
	<div class="flex items-center justify-between gap-2 w-full">
		<!-- GPS Status Pill -->
		<div
			class="hud-backdrop bg-nordic-panel border border-nordic-border px-2.5 py-1 rounded-full flex items-center gap-2 shadow-lg min-w-[88px]"
			data-purpose="gps-status"
			role="status"
			aria-label={gpsAriaLabel}
		>
			<span class="relative flex h-2 w-2 shrink-0" aria-hidden="true">
				{#if tone.ping}
					<span
						class="animate-ping-slow absolute inline-flex h-full w-full rounded-full opacity-75 {tone.ping}"
					></span>
				{/if}
				<span class="relative inline-flex rounded-full h-2 w-2 {tone.dot}"></span>
			</span>
			<span
				class="font-mono text-[11px] font-semibold tracking-tight tabular-nums truncate {tone.text}"
				aria-hidden="true"
			>
				{#if gps.status === 'active' && gps.accuracyM !== null && gps.latitude !== null}
					GPS ±{Math.round(gps.accuracyM)}m
					<span class="text-slate-400 font-normal">
						• {staleLabel ? `${staleLabel} sedan` : `${gps.latitude.toFixed(4)}°N`}
					</span>
				{:else if gps.status === 'initializing'}
					GPS <span class="text-slate-400 font-normal">söker…</span>
				{:else if gps.status === 'denied'}
					GPS nekad
				{:else if gps.status === 'unavailable'}
					GPS saknas
				{:else}
					GPS-fel
				{/if}
			</span>
		</div>

		<!-- Offline Badge + Tilt Indicator + Calibration Trigger -->
		<div class="flex items-center gap-1.5 shrink-0">
			{#if !isOnline}
				<div
					class="hud-backdrop bg-nordic-panel border pl-1.5 pr-2 py-0.5 rounded-full flex items-center gap-1 shadow-lg {isOfflineReady
						? 'border-sky-400/40'
						: 'border-amber-450/50'}"
					data-purpose="network-status"
					role="status"
					title={isOfflineReady
						? 'Ingen täckning – appen och sparade provytor fungerar offline'
						: 'Ingen täckning – appen är inte helt cachad ännu'}
				>
					<svg
						class="w-3.5 h-3.5 {isOfflineReady ? 'text-sky-300' : 'text-amber-450'}"
						fill="none"
						stroke="currentColor"
						stroke-linecap="round"
						stroke-linejoin="round"
						stroke-width="2.2"
						viewBox="0 0 24 24"
						aria-hidden="true"
					>
						<path d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.6 5.1"></path>
						<path d="M5 12.6a10 10 0 0 1 5.2-2.6M19 12.6a10 10 0 0 0-2.5-1.7"></path>
						<path d="M8.5 16.4a5 5 0 0 1 7 0"></path>
						<line x1="12" y1="20" x2="12.01" y2="20"></line>
						<line x1="2" y1="2" x2="22" y2="22"></line>
					</svg>
					<!-- Stacked to stay narrow: the GPS pill keeps its room on a 390 px screen. -->
					<span
						class="flex flex-col font-mono text-[9px] font-bold leading-[1.05] tracking-tight whitespace-nowrap {isOfflineReady
							? 'text-sky-200'
							: 'text-amber-300'}"
					>
						<span>Offline</span>
						<span class="font-semibold {isOfflineReady ? 'text-emerald-300' : 'text-amber-300/80'}">
							{isOfflineReady ? '(Redo)' : '(Ej cachad)'}
						</span>
					</span>
				</div>
			{/if}
			{#if tiltDegrees !== null}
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
			{/if}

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

		<!-- Saved Plots (offline) -->
		<button
			type="button"
			onclick={onOpenSavedPlots}
			aria-label="Provytor ({savedPlotCount})"
			title="Sparade provytor ({savedPlotCount})"
			class="hud-backdrop bg-nordic-panel border border-nordic-border hover:border-amber-450/60 self-stretch px-2 rounded-xl flex flex-col items-center justify-center leading-none shadow-md text-slate-200 hover:text-amber-450 transition active:scale-95 cursor-pointer"
		>
			<span class="flex items-center gap-1">
				<svg
					class="w-3.5 h-3.5 text-amber-450"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					viewBox="0 0 24 24"
					aria-hidden="true"
				>
					<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"></path>
					<circle cx="12" cy="9.5" r="2.5"></circle>
				</svg>
				<span class="font-mono text-xs font-bold tabular-nums">{savedPlotCount}</span>
			</span>
			<span class="font-mono text-[8px] uppercase tracking-wider text-slate-400 mt-0.5">Ytor</span>
		</button>
	</div>
</header>
