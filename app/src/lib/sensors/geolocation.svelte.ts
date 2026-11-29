export type GeoStatus = 'initializing' | 'active' | 'denied' | 'unavailable' | 'error';

/** A position fix as stored with a plot. */
export interface GpsFix {
	latitude: number;
	longitude: number;
	accuracyM: number;
	/** `Date.now()` when the fix was received. */
	timestamp: number;
}

/** Read-only view of the live GPS state, passed to components. */
export interface GpsReading {
	latitude: number | null;
	longitude: number | null;
	accuracyM: number | null;
	status: GeoStatus;
	lastUpdatedAt: number | null;
}

const WATCH_OPTIONS: PositionOptions = {
	enableHighAccuracy: true,
	maximumAge: 5000,
	timeout: 15000
};

/**
 * A plot is only tagged with the last fix if it is at most this old. Under
 * dense canopy the watch can go quiet for minutes; tagging a plot with the
 * previous plot's position would be silently wrong, so we save `null` instead.
 */
export const MAX_FIX_AGE_FOR_PLOT_MS = 120_000;

/**
 * Continuous GPS via `watchPosition`, keeping the latest fix warm while the
 * user sweeps a plot.
 *
 * ```ts
 * const gps = new GeolocationService();
 * onMount(() => { gps.start(); return () => gps.stop(); });
 * ```
 */
export class GeolocationService implements GpsReading {
	latitude = $state<number | null>(null);
	longitude = $state<number | null>(null);
	accuracyM = $state<number | null>(null);
	status = $state<GeoStatus>('initializing');
	lastUpdatedAt = $state<number | null>(null);

	#watchId: number | null = null;

	start(): void {
		if (this.#watchId !== null) return;
		if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
			this.status = 'unavailable';
			return;
		}
		this.status = this.lastUpdatedAt === null ? 'initializing' : this.status;
		this.#watchId = navigator.geolocation.watchPosition(
			this.#onPosition,
			this.#onError,
			WATCH_OPTIONS
		);
	}

	stop(): void {
		if (this.#watchId !== null && typeof navigator !== 'undefined') {
			navigator.geolocation.clearWatch(this.#watchId);
		}
		this.#watchId = null;
	}

	/** Latest fix if it is recent enough to describe the plot being saved now. */
	fixForPlot(now = Date.now()): GpsFix | null {
		if (
			this.latitude === null ||
			this.longitude === null ||
			this.accuracyM === null ||
			this.lastUpdatedAt === null ||
			now - this.lastUpdatedAt > MAX_FIX_AGE_FOR_PLOT_MS
		) {
			return null;
		}
		return {
			latitude: this.latitude,
			longitude: this.longitude,
			accuracyM: this.accuracyM,
			timestamp: this.lastUpdatedAt
		};
	}

	#onPosition = (position: GeolocationPosition): void => {
		const { latitude, longitude, accuracy } = position.coords;
		this.latitude = latitude;
		this.longitude = longitude;
		this.accuracyM = accuracy;
		this.lastUpdatedAt = Date.now();
		this.status = 'active';
	};

	#onError = (error: GeolocationPositionError): void => {
		switch (error.code) {
			case error.PERMISSION_DENIED:
				this.status = 'denied';
				this.stop();
				break;
			case error.POSITION_UNAVAILABLE:
				// Keep watching: a fix may still arrive (e.g. after leaving dense canopy).
				if (this.lastUpdatedAt === null) this.status = 'unavailable';
				break;
			case error.TIMEOUT:
				// Normal under canopy. Keep the last fix; the watch keeps trying.
				if (this.lastUpdatedAt === null) this.status = 'initializing';
				break;
			default:
				this.status = 'error';
		}
	};
}
