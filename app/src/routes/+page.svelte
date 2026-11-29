<script lang="ts">
	import { onMount } from 'svelte';
	import { asset } from '$app/paths';
	import { CameraFeed } from '#lib/camera/camera.svelte.ts';
	import CalibrationModal from '#lib/components/CalibrationModal.svelte';
	import CompassArc from '#lib/components/CompassArc.svelte';
	import ControlDeck from '#lib/components/ControlDeck.svelte';
	import RelascopeReticle from '#lib/components/RelascopeReticle.svelte';
	import ResultBottomSheet from '#lib/components/ResultBottomSheet.svelte';
	import SavedPlotsModal from '#lib/components/SavedPlotsModal.svelte';
	import TopStatusBar from '#lib/components/TopStatusBar.svelte';
	import { LensCalibration, type CalibrationMethod } from '#lib/forestry/calibration.svelte.ts';
	import { resolveFrame, reticleGapPx, type ViewGeometry } from '#lib/forestry/optics.ts';
	import { CompassSensor } from '#lib/sensors/compass.svelte.ts';
	import { GeolocationService } from '#lib/sensors/geolocation.svelte.ts';
	import { normalizeDeg } from '#lib/sensors/heading.ts';
	import { NetworkStatus } from '#lib/sensors/network.svelte.ts';
	import { ScreenWakeLock } from '#lib/sensors/wakeLock.svelte.ts';
	import { downloadPlots, type ExportFormat } from '#lib/storage/exportPlots.ts';
	import { PlotStore } from '#lib/storage/plotStore.svelte.ts';
	import { newPlotId, type SavedPlot } from '#lib/storage/plotsDb.ts';
	import type { BafFactor, SavePlotInput, Species } from '#lib/types.ts';

	const camera = new CameraFeed();
	const calibration = new LensCalibration();
	const compass = new CompassSensor();
	const gps = new GeolocationService();
	const plotStore = new PlotStore();
	const wakeLock = new ScreenWakeLock();
	const network = new NetworkStatus();

	onMount(() => {
		calibration.load();
		compass.start();
		gps.start();
		network.start();
		void plotStore.load();
		void camera.start();
		return () => {
			camera.stop();
			compass.destroy();
			gps.stop();
			network.stop();
			wakeLock.disable();
		};
	});

	// Keep the screen awake while the live viewfinder is in use (re-acquired after tab switches).
	$effect(() => {
		if (camera.isLive) wakeLock.enable();
		else wakeLock.disable();
	});

	let savedPlotsOpen = $state(false);

	/** Dev-slider / arrow-key heading, only used while the compass is simulated. */
	let devHeading = $state(0);

	function setDevHeading(deg: number) {
		devHeading = deg;
		compass.setSimulatedHeading(deg);
	}

	// Haptic cue the moment the 360° loop closes (the visual cue lives in CompassArc).
	$effect(() => {
		if (!compass.isSweepComplete) return;
		try {
			navigator.vibrate?.([40, 60, 40]);
		} catch {
			// Vibration API absent (iOS) or blocked.
		}
	});

	// Size of the viewfinder the video covers (tracks window resize, rotation and dvh changes).
	let viewportWidth = $state(0);
	let viewportHeight = $state(0);

	let geometry = $derived<ViewGeometry | null>(
		viewportWidth > 0 && viewportHeight > 0
			? {
					viewport: { width: viewportWidth, height: viewportHeight },
					frame: resolveFrame({ width: viewportWidth, height: viewportHeight }, camera.frameSize)
				}
			: null
	);

	let calibrationOpen = $state(false);

	let species = $state<Species>('tall');
	let baf = $state<BafFactor>(1);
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

	let gapPx = $derived(geometry ? reticleGapPx(calibration.horizontalFovDeg, geometry, baf) : 0);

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
		compass.resetSweep();
		showResults = false;
		showToast('Ny mätning påbörjad');
	}

	async function handleSavePlot({ dominantHeightM, assessment, note }: SavePlotInput): Promise<boolean> {
		const fix = gps.fixForPlot();
		const plot: SavedPlot = {
			id: newPlotId(),
			createdAt: new Date().toISOString(),
			latitude: fix?.latitude ?? null,
			longitude: fix?.longitude ?? null,
			gpsAccuracyM: fix?.accuracyM ?? null,
			species,
			baf,
			treeCount,
			basalAreaM2Ha: basalArea,
			dominantHeightM,
			assessment,
			...(note ? { note } : {})
		};
		try {
			await plotStore.add(plot);
		} catch (err) {
			console.error('Failed to save plot', err);
			showToast('Kunde inte spara provytan – försök igen');
			return false;
		}
		// Ready for the next plot.
		countedSpeciesHistory = [];
		compass.resetSweep();
		showResults = false;
		showToast(fix ? 'Provyta sparad offline' : 'Provyta sparad offline (utan GPS)');
		return true;
	}

	function handleExport(format: ExportFormat) {
		try {
			const filename = downloadPlots(plotStore.plots, format);
			showToast(`Exporterar ${filename}`);
		} catch (err) {
			console.error('Export failed', err);
			showToast('Exporten misslyckades');
		}
	}

	async function handleDeletePlot(id: string) {
		try {
			await plotStore.remove(id);
			showToast('Provyta borttagen');
		} catch (err) {
			console.error('Failed to delete plot', err);
			showToast('Kunde inte ta bort provytan');
		}
	}

	function openSavedPlots() {
		showResults = false;
		savedPlotsOpen = true;
	}

	function handleCalibrate() {
		showResults = false;
		calibrationOpen = true;
	}

	function handleSaveCalibration(lensFovDeg: number, method: CalibrationMethod) {
		calibration.save(lensFovDeg, method);
		calibrationOpen = false;
		showToast(`Kalibrering sparad: FOV ${calibration.horizontalFovDeg.toFixed(1)}°`);
	}

	function handleResetCalibration() {
		calibration.reset();
		showToast(`Återställd till standard-FOV ${calibration.horizontalFovDeg}°`);
	}

	function handleKeydown(event: KeyboardEvent) {
		if (showResults || calibrationOpen || savedPlotsOpen || !compass.isSimulated) return;
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			setDevHeading(normalizeDeg(devHeading + 10));
		} else if (event.key === 'ArrowLeft') {
			event.preventDefault();
			setDevHeading(normalizeDeg(devHeading - 10));
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="h-[100dvh] w-full overflow-hidden bg-slate-950 flex justify-center items-center">
	<!-- Mobile Instrument Viewport Container -->
	<div
		bind:clientWidth={viewportWidth}
		bind:clientHeight={viewportHeight}
		class="relative w-full max-w-[430px] h-[100dvh] sm:max-h-[900px] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] overflow-hidden bg-nordic-base flex flex-col justify-between shadow-2xl border-x sm:border border-slate-800/80 sm:rounded-[36px]"
	>
		<!-- Viewfinder Feed: live rear camera, or static forest backdrop in simulated mode -->
		<div class="absolute inset-0 z-0 pointer-events-none overflow-hidden bg-nordic-base">
			{#if camera.status === 'simulated'}
				<img
					src={asset('forest-bg.png')}
					alt="Simulerad vy mot svensk barrskog i Västerbotten"
					class="w-full h-full object-cover object-center brightness-[0.88] contrast-[1.06]"
				/>
				<div class="absolute inset-0 bg-slate-950/25 mix-blend-multiply"></div>
			{:else}
				<!-- No CSS transforms/scale here: the optics assume a plain object-cover fit. -->
				<video
					{@attach camera.attach}
					autoplay
					playsinline
					muted
					disablepictureinpicture
					aria-label="Live-bild från bakre kameran"
					class="w-full h-full object-cover object-center transition-opacity duration-300 {camera.isLive &&
					camera.frameSize
						? 'opacity-100'
						: 'opacity-0'}"
				></video>
			{/if}
			{#if !calibrationOpen}
				<div
					class="absolute inset-0 bg-gradient-to-b from-black/70 via-black/0 to-black/80"
				></div>
			{/if}
		</div>

		<!-- Camera Startup / Error / Fallback State -->
		{#if camera.status === 'requesting'}
			<div
				class="absolute inset-0 z-40 flex items-center justify-center pointer-events-none"
				role="status"
			>
				<div
					class="hud-backdrop bg-nordic-panel border border-nordic-border rounded-full px-3.5 py-1.5 flex items-center gap-2 font-mono text-[11px] text-slate-200 shadow-xl"
				>
					<span class="w-2 h-2 rounded-full bg-amber-450 animate-pulse"></span>
					Startar kamera…
				</div>
			</div>
		{:else if camera.status === 'error' && camera.error}
			<div
				class="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center px-5"
				role="alertdialog"
				aria-modal="true"
				aria-labelledby="camera-error-title"
				aria-describedby="camera-error-message"
			>
				<div
					class="w-full hud-backdrop bg-surface-container-lowest/95 border border-amber-450/40 rounded-2xl p-4 shadow-2xl flex flex-col gap-3"
				>
					<div class="flex items-center gap-2.5">
						<div
							class="w-9 h-9 rounded-xl bg-amber-450/15 border border-amber-450/40 flex items-center justify-center shrink-0"
						>
							<svg
								class="w-5 h-5 text-amber-450"
								fill="none"
								stroke="currentColor"
								stroke-linecap="round"
								stroke-linejoin="round"
								stroke-width="2"
								viewBox="0 0 24 24"
							>
								<path d="M23 7l-7 5 7 5V7z"></path>
								<rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect>
								<line x1="1" y1="1" x2="23" y2="23"></line>
							</svg>
						</div>
						<div class="flex flex-col leading-tight">
							<span class="font-mono text-[9px] uppercase tracking-wider text-amber-450">
								Kamera ej tillgänglig
							</span>
							<h2 id="camera-error-title" class="text-base font-semibold text-white">
								{camera.error.title}
							</h2>
						</div>
					</div>
					<p id="camera-error-message" class="text-[12px] leading-snug text-slate-300">
						{camera.error.message}
					</p>
					<div class="grid grid-cols-2 gap-2">
						<button
							type="button"
							onclick={() => void camera.start()}
							class="h-12 bg-gradient-to-b from-amber-450 to-amber-550 border-t border-amber-300 text-slate-950 rounded-xl font-tech text-sm font-extrabold tracking-wider uppercase shadow-glow-amber active:scale-95 transition cursor-pointer"
						>
							Försök igen
						</button>
						<button
							type="button"
							onclick={() => camera.simulate()}
							class="h-12 bg-surface-container hover:bg-surface-variant border border-white/10 text-slate-200 rounded-xl font-mono text-xs font-semibold active:scale-95 transition cursor-pointer leading-tight"
						>
							Simulerat läge
						</button>
					</div>
				</div>
			</div>
		{/if}

		<!-- Instrument HUD (hidden while calibrating so the brackets have a clear view) -->
		<div class="contents" class:invisible={calibrationOpen} inert={calibrationOpen}>

		<!-- Discreet Dev-Slider: simulated compass heading (only without a real sensor). ←/→ = ±10° -->
		{#if compass.isSimulated}
			<div
				class="relative z-30 flex items-center gap-2 px-3 py-1 bg-slate-950/85 border-b border-white/10 text-[10px] font-mono text-slate-400"
			>
				<span class="uppercase tracking-wider text-amber-450/90 shrink-0">DEV KOMPASS</span>
				<input
					type="range"
					min="0"
					max="360"
					step="1"
					value={devHeading}
					oninput={(e) => setDevHeading(e.currentTarget.valueAsNumber)}
					aria-label="Simulera kompassriktning 0 till 360 grader"
					class="w-full h-1 accent-amber-450 cursor-pointer"
				/>
				<span class="tabular-nums text-slate-200 w-9 text-right shrink-0">{devHeading}°</span>
			</div>
		{/if}

		<!-- Top HUD Status Bar -->
		<TopStatusBar
			{gps}
			tiltDegrees={0.2}
			{species}
			{baf}
			onSpeciesChange={(next: Species) => (species = next)}
			onBafChange={(next: BafFactor) => (baf = next)}
			onCalibrate={handleCalibrate}
			isCalibrated={calibration.isCalibrated}
			savedPlotCount={plotStore.count}
			onOpenSavedPlots={openSavedPlots}
			isOnline={network.isOnline}
			isOfflineReady={network.isOfflineReady}
		/>

		<!-- Center Optical Viewfinder HUD -->
		<main
			class="relative z-10 flex-1 flex flex-col items-center justify-between w-full py-1 pointer-events-none"
			data-purpose="optical-viewfinder-hud"
		>
			<CompassArc
				heading={compass.heading}
				startHeading={compass.startHeading}
				accumulatedSweepDeg={compass.accumulatedSweepDeg}
				sweepProgressDeg={compass.sweepProgressDeg}
				isSweepComplete={compass.isSweepComplete}
				permissionState={compass.permissionState}
				isSimulated={compass.isSimulated}
				slopeDegrees={1.4}
				onRequestPermission={() => void compass.requestPermission()}
				onResetSweep={() => compass.resetSweep()}
			/>

			<RelascopeReticle
			{baf}
			{species}
			{gapPx}
			lensFovDeg={calibration.horizontalFovDeg}
			isCalibrated={calibration.isCalibrated}
			onCalibrate={handleCalibrate}
		/>

		{#if camera.status === 'simulated'}
			<span
				class="absolute top-1/2 left-3 -translate-y-1/2 font-mono text-[9px] uppercase tracking-wider text-slate-400 bg-slate-950/70 border border-white/10 px-1.5 py-0.5 rounded [writing-mode:vertical-rl] rotate-180"
			>
				Simulerat läge
			</span>
		{/if}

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
		</div>

		<!-- A4 Calibration Overlay -->
		{#if calibrationOpen && geometry}
			<CalibrationModal
				{geometry}
				lensFovDeg={calibration.horizontalFovDeg}
				isCalibrated={calibration.isCalibrated}
				calibratedAt={calibration.calibratedAt}
				cameraLive={camera.isLive}
				onSave={handleSaveCalibration}
				onReset={handleResetCalibration}
				onClose={() => (calibrationOpen = false)}
			/>
		{/if}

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
			sweepAngle={compass.sweepProgressDeg}
			{gps}
			onNewMeasurement={handleNewMeasurement}
			onSavePlot={handleSavePlot}
			onClose={() => (showResults = false)}
		/>

		<!-- Saved Plots Drawer (offline, IndexedDB) -->
		{#if savedPlotsOpen}
			<SavedPlotsModal
				plots={plotStore.plots}
				loaded={plotStore.loaded}
				error={plotStore.error}
				onDelete={handleDeletePlot}
				onExport={handleExport}
				onClose={() => (savedPlotsOpen = false)}
			/>
		{/if}
	</div>
</div>
