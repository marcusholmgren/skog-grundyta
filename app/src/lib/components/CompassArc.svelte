<script lang="ts">
	interface Props {
		sweepAngle: number;
		slopeDegrees?: number;
	}

	let { sweepAngle, slopeDegrees = 1.4 }: Props = $props();

	const CARDINALS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const;

	let normalizedAngle = $derived(((sweepAngle % 360) + 360) % 360);
	let displayAngle = $derived(Math.round(sweepAngle === 360 ? 360 : normalizedAngle));
	let progressRatio = $derived(Math.min(1, Math.max(0, sweepAngle / 360)));
	let progressPercent = $derived(Math.round(progressRatio * 100));
	let sectorCount = $derived(Math.min(12, Math.max(0, Math.round(progressRatio * 12))));

	let cardinal = $derived.by(() => {
		const index = Math.round(normalizedAngle / 22.5) % 16;
		return CARDINALS[index];
	});

	// Semicircle arc math: radius = 40, center = (50, 48), arc from 180deg (left) to 0deg (right)
	const ARC_LENGTH = Math.PI * 40; // ~125.66
	let dashOffset = $derived(ARC_LENGTH * (1 - progressRatio));
</script>

<div
	class="pointer-events-auto flex flex-col items-center gap-1.5 w-full px-4"
	data-purpose="compass-sweep-tracker"
>
	<!-- Semicircular 360° Compass Progress Card -->
	<div
		class="hud-backdrop bg-nordic-panel border border-nordic-border rounded-2xl px-3.5 py-2 flex items-center justify-between w-full shadow-xl"
	>
		<!-- Left: Heading Reading -->
		<div class="flex items-center gap-2 min-w-[96px]">
			<svg class="w-4 h-4 text-amber-450 shrink-0" fill="currentColor" viewBox="0 0 24 24">
				<polygon points="12,2 19,21 12,17 5,21"></polygon>
			</svg>
			<div class="flex flex-col leading-tight">
				<span class="font-mono text-xs font-extrabold tracking-wider text-white tabular-nums">
					{String(displayAngle).padStart(3, '0')}° {cardinal}
				</span>
				<span class="font-mono text-[9px] text-slate-400 uppercase tracking-wider">
					Kompassriktning
				</span>
			</div>
		</div>

		<!-- Center: Semicircular 360° Progress Arc -->
		<div class="relative flex flex-col items-center justify-center">
			<svg class="w-24 h-12 overflow-visible" viewBox="0 0 100 54" aria-label="360° svepprogress">
				<!-- Background Semicircular Track -->
				<path
					d="M 10 48 A 40 40 0 0 1 90 48"
					fill="none"
					stroke="rgba(255,255,255,0.14)"
					stroke-width="6"
					stroke-linecap="round"
				/>
				<!-- Tick marks along semicircle -->
				<path
					d="M 10 48 A 40 40 0 0 1 90 48"
					fill="none"
					stroke="rgba(255,255,255,0.2)"
					stroke-width="1"
					stroke-dasharray="1 9.47"
				/>
				<!-- Active Sweep Progress Arc -->
				<path
					d="M 10 48 A 40 40 0 0 1 90 48"
					fill="none"
					stroke={progressPercent >= 100 ? '#10B981' : '#F57C00'}
					stroke-width="6"
					stroke-linecap="round"
					stroke-dasharray={ARC_LENGTH}
					stroke-dashoffset={dashOffset}
					class="transition-[stroke-dashoffset,stroke] duration-150"
				/>
				<!-- Center Readout inside Semicircle -->
				<text
					x="50"
					y="43"
					text-anchor="middle"
					class="fill-white font-mono text-[13px] font-extrabold tabular-nums"
				>
					{progressPercent}%
				</text>
			</svg>
		</div>

		<!-- Right: Sector & Completion Status -->
		<div class="flex flex-col items-end min-w-[88px] leading-tight">
			<span class="text-[10px] font-mono uppercase font-bold text-slate-200 tabular-nums">
				Svep {sectorCount}/12
			</span>
			<span
				class="text-[9px] font-mono font-semibold tracking-tight tabular-nums {progressPercent >=
				100
					? 'text-emerald-400'
					: 'text-amber-450'}"
			>
				{progressPercent >= 100 ? '360° Klart' : `${360 - displayAngle}° kvar`}
			</span>
		</div>
	</div>

	<!-- Slope / Inclination Real-Time Correction Badge -->
	<div
		class="hud-backdrop bg-slate-900/80 border border-slate-700/60 rounded-full px-3 py-0.5 flex items-center gap-1.5 shadow"
	>
		<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
		<span class="font-mono text-[10px] text-slate-200 tabular-nums">
			Lutning: <strong class="text-white">+{slopeDegrees.toFixed(1)}°</strong> (Auto-kompenserad)
		</span>
	</div>
</div>
