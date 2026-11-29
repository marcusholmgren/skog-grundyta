<script lang="ts">
	import { scale } from 'svelte/transition';
	import type { CompassPermission } from '#lib/sensors/compass.svelte.ts';
	import { cardinalSv, displayHeading, shortestAngleDelta } from '#lib/sensors/heading.ts';

	interface Props {
		heading: number | null;
		startHeading: number | null;
		/** Signed net rotation since start (clockwise positive). */
		accumulatedSweepDeg: number;
		/** |accumulatedSweepDeg| clamped to 0–360. */
		sweepProgressDeg: number;
		isSweepComplete: boolean;
		permissionState: CompassPermission;
		isSimulated: boolean;
		slopeDegrees?: number | null;
		onRequestPermission: () => void;
		onResetSweep: () => void;
	}

	let {
		heading,
		startHeading,
		accumulatedSweepDeg,
		sweepProgressDeg,
		isSweepComplete,
		permissionState,
		isSimulated,
		slopeDegrees = null,
		onRequestPermission,
		onResetSweep
	}: Props = $props();

	/** Within this many degrees of closing the loop, the start marker starts pulsing. */
	const APPROACH_DEG = 30;

	// Ring geometry (viewBox 0 0 64 64). The ring is start-up: 12 o'clock = start tree.
	const CX = 32;
	const CY = 32;
	const R = 24;
	const CIRC = 2 * Math.PI * R;
	const SECTOR_TICKS = Array.from({ length: 12 }, (_, i) => i * 30);

	let headingLabel = $derived(
		heading === null ? '---' : String(displayHeading(heading)).padStart(3, '0')
	);
	let cardinal = $derived(heading === null ? '' : cardinalSv(heading));
	let startLabel = $derived(
		startHeading === null ? null : String(displayHeading(startHeading)).padStart(3, '0')
	);

	let progressRatio = $derived(Math.min(1, Math.max(0, sweepProgressDeg / 360)));
	let progressPercent = $derived(Math.floor(progressRatio * 100));
	let sectorCount = $derived(Math.min(12, Math.floor(sweepProgressDeg / 30)));
	let remainingDeg = $derived(Math.max(0, Math.ceil(360 - sweepProgressDeg)));
	let isCounterClockwise = $derived(accumulatedSweepDeg < 0);
	let isApproachingStart = $derived(!isSweepComplete && remainingDeg <= APPROACH_DEG);
	let dashOffset = $derived(CIRC * (1 - progressRatio));

	/** Point on the ring `deg` clockwise from 12 o'clock. */
	function ringPoint(deg: number, radius = R): { x: number; y: number } {
		const rad = (deg * Math.PI) / 180;
		return { x: CX + radius * Math.sin(rad), y: CY - radius * Math.cos(rad) };
	}

	// Current aim relative to the start tree (signed, so it follows the sweep direction).
	let cursor = $derived(ringPoint(accumulatedSweepDeg));
	// North, expressed in the start-up frame, for orientation.
	let northPoint = $derived(
		startHeading === null ? null : ringPoint(shortestAngleDelta(startHeading, 0), R + 7)
	);

	let accent = $derived(isSweepComplete ? '#10B981' : '#F57C00');
</script>

<div
	class="pointer-events-auto flex flex-col items-center gap-1.5 w-full px-4"
	data-purpose="compass-sweep-tracker"
>
	<!-- 360° Compass & Sweep Card -->
	<div
		class="hud-backdrop bg-nordic-panel border rounded-2xl px-3.5 py-1.5 flex items-center justify-between w-full shadow-xl transition-[border-color,box-shadow] duration-300 {isSweepComplete
			? 'border-emerald-500/70 shadow-glow-emerald'
			: 'border-nordic-border'}"
	>
		<!-- Left: Live Heading -->
		<div class="flex items-center gap-2 min-w-[96px]">
			<svg
				class="w-4 h-4 shrink-0 transition-transform duration-150 {heading === null
					? 'text-slate-500'
					: 'text-amber-450'}"
				style:transform="rotate({heading === null ? 0 : -heading}deg)"
				fill="currentColor"
				viewBox="0 0 24 24"
				aria-hidden="true"
			>
				<polygon points="12,2 19,21 12,17 5,21"></polygon>
			</svg>
			<div class="flex flex-col leading-tight">
				<span
					class="font-mono text-xs font-extrabold tracking-wider text-white tabular-nums"
					aria-live="off"
				>
					{headingLabel}° <span class="inline-block min-w-[2ch]">{cardinal}</span>
				</span>
				{#if isSimulated}
					<span class="font-mono text-[9px] text-amber-450/90 uppercase tracking-wider">
						Simulerad kompass
					</span>
				{:else if heading === null}
					<span class="font-mono text-[9px] text-slate-400 uppercase tracking-wider">
						Söker kompass…
					</span>
				{:else}
					<span class="font-mono text-[9px] text-slate-400 uppercase tracking-wider tabular-nums">
						Start {startLabel ?? '---'}°
					</span>
				{/if}
			</div>
		</div>

		<!-- Center: Start-anchored 360° Sweep Ring -->
		<svg
			class="w-16 h-16 overflow-visible shrink-0"
			viewBox="0 0 64 64"
			role="img"
			aria-label="Svep {Math.round(sweepProgressDeg)} av 360 grader"
		>
			<!-- Track -->
			<circle cx={CX} cy={CY} r={R} fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="5" />
			<!-- 30° sector ticks -->
			{#each SECTOR_TICKS as deg (deg)}
				{@const a = ringPoint(deg, R - 4)}
				{@const b = ringPoint(deg, R + 4)}
				<line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(8,14,26,0.9)" stroke-width="1" />
			{/each}
			<!-- Progress (mirrored for counter-clockwise sweeps) -->
			<circle
				cx={CX}
				cy={CY}
				r={R}
				fill="none"
				stroke={accent}
				stroke-width="5"
				stroke-linecap={progressRatio > 0 && progressRatio < 1 ? 'round' : 'butt'}
				stroke-dasharray={CIRC}
				stroke-dashoffset={dashOffset}
				transform={isCounterClockwise
					? `translate(${2 * CX} 0) scale(-1 1) rotate(-90 ${CX} ${CY})`
					: `rotate(-90 ${CX} ${CY})`}
				class="transition-[stroke-dashoffset,stroke] duration-150"
			/>
			<!-- North reference -->
			{#if northPoint}
				<text
					x={northPoint.x}
					y={northPoint.y}
					text-anchor="middle"
					dominant-baseline="central"
					class="fill-slate-400 font-mono text-[7px] font-bold">N</text
				>
			{/if}
			<!-- Start-tree marker at 12 o'clock -->
			<g class={isApproachingStart ? 'animate-pulse' : ''}>
				<polygon
					points="{CX - 4},{CY - R - 10} {CX + 4},{CY - R - 10} {CX},{CY - R - 4}"
					fill={isSweepComplete || isApproachingStart ? '#10B981' : '#FFFFFF'}
				/>
				<line
					x1={CX}
					y1={CY - R - 4}
					x2={CX}
					y2={CY - R + 4}
					stroke={isSweepComplete || isApproachingStart ? '#10B981' : '#FFFFFF'}
					stroke-width="1.5"
				/>
			</g>
			<!-- Current aim -->
			{#if heading !== null}
				<circle
					cx={cursor.x}
					cy={cursor.y}
					r="3.5"
					fill="#FFFFFF"
					stroke={accent}
					stroke-width="1.5"
				/>
			{/if}
			<!-- Center readout -->
			<text
				x={CX}
				y={CY - 1}
				text-anchor="middle"
				class="fill-white font-mono text-[11px] font-extrabold tabular-nums">{progressPercent}%</text
			>
			<text
				x={CX}
				y={CY + 9}
				text-anchor="middle"
				class="fill-slate-400 font-mono text-[6.5px] tabular-nums"
				>{Math.round(sweepProgressDeg)}°</text
			>
		</svg>

		<!-- Right: Sector Status & Zero Action -->
		<div class="flex flex-col items-end gap-1 min-w-[88px] leading-tight">
			<span class="text-[10px] font-mono uppercase font-bold text-slate-200 tabular-nums">
				Svep {sectorCount}/12
			</span>
			<span
				class="text-[9px] font-mono font-semibold tracking-tight tabular-nums {isSweepComplete
					? 'text-emerald-400'
					: isApproachingStart
						? 'text-emerald-300'
						: 'text-amber-450'}"
			>
				{isSweepComplete ? '360° Varv klart!' : `${remainingDeg}° kvar`}
			</span>
			<button
				type="button"
				onclick={onResetSweep}
				disabled={heading === null}
				aria-label="Nollställ varv och sätt nuvarande riktning som start"
				class="mt-0.5 px-1.5 py-0.5 rounded-md border border-white/15 bg-slate-900/70 hover:border-amber-450/60 hover:text-amber-450 disabled:opacity-40 font-mono text-[9px] font-semibold text-slate-300 uppercase tracking-wide active:scale-95 transition cursor-pointer"
			>
				Nollställ varv
			</button>
		</div>
	</div>

	<!-- iOS: orientation permission must be granted from a tap -->
	{#if permissionState === 'prompt'}
		<button
			type="button"
			onclick={onRequestPermission}
			class="w-full h-10 bg-gradient-to-b from-amber-450 to-amber-550 border-t border-amber-300 text-slate-950 rounded-xl flex items-center justify-center gap-2 shadow-glow-amber active:scale-95 transition cursor-pointer"
		>
			<svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
				<polygon points="12,2 19,21 12,17 5,21"></polygon>
			</svg>
			<span class="font-tech text-sm font-extrabold tracking-wider uppercase">Aktivera kompass</span>
		</button>
	{/if}

	<div class="flex items-center gap-1.5">
		{#if isSweepComplete}
			<div
				in:scale={{ start: 0.7, duration: 220 }}
				class="hud-backdrop bg-emerald-950/80 border border-emerald-500/60 rounded-full px-3 py-0.5 flex items-center gap-1.5 shadow-glow-emerald"
				role="status"
			>
				<svg
					class="w-3 h-3 text-emerald-400 stroke-[3]"
					fill="none"
					stroke="currentColor"
					viewBox="0 0 24 24"
					aria-hidden="true"
				>
					<polyline points="20 6 9 17 4 12"></polyline>
				</svg>
				<span class="font-mono text-[10px] font-bold text-emerald-300 uppercase tracking-wide">
					360° Varv klart!
				</span>
			</div>
		{:else if permissionState === 'denied'}
			<span
				class="hud-backdrop bg-slate-900/80 border border-amber-450/40 rounded-full px-3 py-0.5 font-mono text-[10px] text-amber-300 whitespace-nowrap"
				title="Kompassåtkomst nekad – simulerat läge"
			>
				Kompass nekad
			</span>
		{/if}

		<!-- Slope / Inclination Real-Time Correction Badge (shown only when real slope is measured) -->
		{#if slopeDegrees !== null}
			<div
				class="hud-backdrop bg-slate-900/80 border border-slate-700/60 rounded-full px-3 py-0.5 flex items-center gap-1.5 shadow"
			>
				<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
				<span class="font-mono text-[10px] text-slate-200 tabular-nums whitespace-nowrap">
					Lutning: <strong class="text-white">{slopeDegrees >= 0 ? '+' : ''}{slopeDegrees.toFixed(1)}°</strong>
					{isSweepComplete || permissionState === 'denied' ? '' : '(Auto-kompenserad)'}
				</span>
			</div>
		{/if}
	</div>
</div>
