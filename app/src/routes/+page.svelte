<script lang="ts">
	import CompassArc from '#lib/components/CompassArc.svelte';
	import ControlDeck from '#lib/components/ControlDeck.svelte';
	import RelascopeReticle from '#lib/components/RelascopeReticle.svelte';
	import ResultBottomSheet from '#lib/components/ResultBottomSheet.svelte';
	import TopStatusBar from '#lib/components/TopStatusBar.svelte';
	import type { BafFactor, GpsFix, Species } from '#lib/types.ts';

	// Mocked sensor & measurement state (to be wired to hardware APIs in Steps 2–3)
	const gpsFix: GpsFix = {
		accuracyMeters: 3,
		lat: 64.62,
		lon: 20.95
	};

	let species = $state<Species>('tall');
	let baf = $state<BafFactor>(1);
	let sweepAngle = $state(240);
	let countedSpeciesHistory = $state<Species[]>([
		'tall',
		'tall',
		'gran',
		'tall',
		'tall',
		'gran',
		'tall',
		'tall',
		'gran',
		'tall',
		'tall',
		'gran'
	]);

	let showResults = $state(false);
	let statusToast = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | null = null;

	let treeCount = $derived(countedSpeciesHistory.length);
	let tallCount = $derived(countedSpeciesHistory.filter((s) => s === 'tall').length);
	let granCount = $derived(countedSpeciesHistory.filter((s) => s === 'gran').length);
	let basalArea = $derived(treeCount * baf);

	function showToast(message: string) {
		statusToast = message;
		if (toastTimer) clearTimeout(toastTimer);
		toastTimer = setTimeout(() => {
			statusToast = null;
		}, 2400);
	}

	function handleCountTree() {
		countedSpeciesHistory.push(species);
	}

	function handleUndo() {
		if (countedSpeciesHistory.length > 0) {
			countedSpeciesHistory.pop();
		}
	}

	function handleNewMeasurement() {
		countedSpeciesHistory = [];
		sweepAngle = 0;
		showResults = false;
		showToast('Ny mätning påbörjad');
	}

	function handleSavePlot(dominantHeight: number) {
		showToast(
			`Provyta sparad: ${basalArea.toFixed(1)} m²/ha • H100 ${dominantHeight.toFixed(1)} m`
		);
	}

	function handleCalibrate() {
		showToast('A4-kalibrering kommer i nästa steg');
	}

	function handleKeydown(event: KeyboardEvent) {
		if (showResults) return;
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			sweepAngle = Math.min(360, sweepAngle + 10);
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			sweepAngle = Math.max(0, sweepAngle - 10);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="h-[100dvh] w-full overflow-hidden bg-slate-950 flex justify-center items-center">
	<!-- Mobile Instrument Viewport Container -->
	<div
		class="relative w-full max-w-[430px] h-[100dvh] sm:max-h-[900px] overflow-hidden bg-nordic-base flex flex-col justify-between shadow-2xl border-x sm:border border-slate-800/80 sm:rounded-[36px]"
	>
		<!-- Dark Forest Placeholder Background (Viewfinder Feed) -->
		<div class="absolute inset-0 z-0 pointer-events-none overflow-hidden bg-nordic-base">
			<img
				src="/forest-bg.png"
				alt="Vy genom sökare mot svensk barrskog i Västerbotten"
				class="w-full h-full object-cover object-center scale-[1.03] brightness-[0.88] contrast-[1.06]"
			/>
			<div
				class="absolute inset-0 bg-gradient-to-b from-black/75 via-black/15 to-black/85"
			></div>
			<div class="absolute inset-0 bg-slate-950/25 mix-blend-multiply"></div>
		</div>

		<!-- Discreet Temporary Dev-Slider for 0°–360° Sweep Simulation -->
		<div
			class="relative z-30 flex items-center gap-2 px-3 py-1 bg-slate-950/85 border-b border-white/10 text-[10px] font-mono text-slate-400"
		>
			<span class="uppercase tracking-wider text-amber-450/90 shrink-0">DEV SWEEP</span>
			<input
				type="range"
				min="0"
				max="360"
				step="1"
				bind:value={sweepAngle}
				aria-label="Simulera svepvinkel 0 till 360 grader"
				class="w-full h-1 accent-amber-450 cursor-pointer"
			/>
			<span class="tabular-nums text-slate-200 w-9 text-right shrink-0">{sweepAngle}°</span>
		</div>

		<!-- Top HUD Status Bar -->
		<TopStatusBar
			gps={gpsFix}
			tiltDegrees={0.2}
			{species}
			{baf}
			onSpeciesChange={(next: Species) => (species = next)}
			onBafChange={(next: BafFactor) => (baf = next)}
			onCalibrate={handleCalibrate}
		/>

		<!-- Center Optical Viewfinder HUD -->
		<main
			class="relative z-10 flex-1 flex flex-col items-center justify-between w-full py-1 pointer-events-none"
			data-purpose="optical-viewfinder-hud"
		>
			<CompassArc {sweepAngle} slopeDegrees={1.4} />

			<RelascopeReticle {baf} {species} />

			<!-- Bottom Optical Guidance Hint -->
			<div class="pointer-events-auto mb-1">
				<div
					class="hud-backdrop bg-nordic-panel border border-amber-450/30 rounded-xl px-3 py-1 flex items-center gap-2 shadow-lg"
				>
					<span class="w-2 h-2 rounded-full bg-amber-450 shrink-0"></span>
					<span class="text-[11px] text-slate-200 font-medium">
						Stammen fyller spalten:
						<strong class="text-amber-450 uppercase font-mono font-bold">Räkna +1 träd</strong>
					</span>
				</div>
			</div>
		</main>

		<!-- Bottom Thumb-Zone Control Deck -->
		<ControlDeck
			{basalArea}
			{treeCount}
			{tallCount}
			{granCount}
			{baf}
			onCountTree={handleCountTree}
			onUndo={handleUndo}
			onFinishSweep={() => (showResults = true)}
		/>

		<!-- Transient HUD Feedback Toast -->
		{#if statusToast}
			<div
				class="absolute top-28 left-1/2 -translate-x-1/2 z-50 hud-backdrop bg-slate-900/95 border border-amber-450/50 text-white px-3.5 py-1.5 rounded-full font-mono text-[11px] shadow-xl whitespace-nowrap pointer-events-none"
				role="status"
			>
				{statusToast}
			</div>
		{/if}

		<!-- Sweep Result & Thinning Assessment Slide-Up Sheet -->
		<ResultBottomSheet
			open={showResults}
			{basalArea}
			{treeCount}
			{species}
			{baf}
			{sweepAngle}
			gps={gpsFix}
			onNewMeasurement={handleNewMeasurement}
			onSavePlot={handleSavePlot}
			onClose={() => (showResults = false)}
		/>
	</div>
</div>
