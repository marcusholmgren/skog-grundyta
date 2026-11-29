<script lang="ts">
	import type { BafFactor, Species } from '#lib/types.ts';

	interface Props {
		baf: BafFactor;
		species?: Species;
	}

	let { baf, species = 'tall' }: Props = $props();

	// BAF 2 optical angle is sqrt(2) * BAF 1 optical angle
	let gapWidthPx = $derived(baf === 1 ? 48 : 68);
	let gapRatioLabel = $derived(baf === 1 ? '1:50' : '1:35.4');
</script>

<div
	class="relative w-64 h-60 flex items-center justify-center my-auto"
	data-purpose="relascope-crosshair"
>
	<!-- Optical Aperture Framing Rings -->
	<div class="absolute inset-2 rounded-full border border-amber-450/25"></div>
	<div class="absolute inset-6 rounded-full border border-dashed border-amber-450/20"></div>

	<!-- Horizon Line Guide -->
	<div
		class="absolute w-full h-[1px] bg-gradient-to-r from-transparent via-amber-450/45 to-transparent"
	></div>

	<!-- Upper Visual Evaluation Helper -->
	<div
		class="absolute -top-2 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-950/85 border border-amber-450/40 px-2.5 py-0.5 rounded-full text-[9px] font-mono tracking-tight text-slate-300 whitespace-nowrap"
	>
		<span class="text-emerald-400 font-bold">STAM &gt; SPALT = IN (+1)</span>
		<span class="text-slate-500">|</span>
		<span class="text-amber-400 font-bold">½ GRÄNS</span>
	</div>

	<!-- Centered Vertical Amber Sight Lines with Crosshair (Dynamic BAF Gap Width) -->
	<div
		style:width="{gapWidthPx}px"
		class="h-24 border-x-2 border-amber-450 reticle-glow relative flex items-center justify-center transition-[width] duration-200 ease-out"
	>
		<!-- Subtle top & bottom bracket caps -->
		<div class="absolute top-0 left-0 right-0 h-[1.5px] bg-amber-450/50"></div>
		<div class="absolute bottom-0 left-0 right-0 h-[1.5px] bg-amber-450/50"></div>

		<!-- Millimeter Tick Marks along left sight line -->
		<div class="absolute -left-2.5 top-0 bottom-0 w-1.5 flex flex-col justify-between py-1 items-end">
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
			<span class="w-1 h-[1px] bg-amber-450/80"></span>
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
			<span class="w-1 h-[1px] bg-amber-450/80"></span>
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
		</div>

		<!-- Millimeter Tick Marks along right sight line -->
		<div
			class="absolute -right-2.5 top-0 bottom-0 w-1.5 flex flex-col justify-between py-1 items-start"
		>
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
			<span class="w-1 h-[1px] bg-amber-450/80"></span>
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
			<span class="w-1 h-[1px] bg-amber-450/80"></span>
			<span class="w-1.5 h-[1.5px] bg-amber-450"></span>
		</div>

		<!-- Center Crosshair & Red Laser Dot -->
		<div class="absolute w-3 h-[1px] bg-amber-450/70"></div>
		<div class="absolute h-3 w-[1px] bg-amber-450/70"></div>
		<div
			class="w-2 h-2 rounded-full bg-red-600 shadow-[0_0_8px_#ef4444] border border-white/80 animate-pulse relative z-10"
		></div>

		<!-- BAF Aperture Ratio Annotation -->
		<span
			class="absolute -bottom-6 text-[9px] font-mono font-bold text-amber-450 tracking-wider bg-slate-950/85 px-1.5 py-0.5 rounded border border-amber-450/30 whitespace-nowrap tabular-nums"
		>
			BAF {baf} • {gapRatioLabel}
		</span>
	</div>

	<!-- Right Side Stadiametric Range Finder Reading -->
	<div
		class="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1 bg-slate-950/80 border border-slate-700/80 rounded px-1.5 py-1 flex flex-col items-center"
	>
		<span class="text-[8px] font-mono text-slate-400">SLAG</span>
		<span class="text-[10px] font-mono font-bold text-amber-400 uppercase">{species}</span>
	</div>
</div>
