/**
 * Online/offline state plus whether the service worker has the app shell
 * cached, so the HUD can say "Offline (Redo)" with confidence.
 */
export class NetworkStatus {
	isOnline = $state(true);
	/** An active service worker exists, i.e. the precached app shell can boot offline. */
	isOfflineReady = $state(false);

	#started = false;

	start(): void {
		if (this.#started || typeof window === 'undefined') return;
		this.#started = true;
		this.isOnline = navigator.onLine;
		window.addEventListener('online', this.#update);
		window.addEventListener('offline', this.#update);

		if ('serviceWorker' in navigator) {
			if (navigator.serviceWorker.controller) this.isOfflineReady = true;
			// Resolves once a service worker is active (first install completes in the background).
			void navigator.serviceWorker.ready.then(() => {
				if (this.#started) this.isOfflineReady = true;
			});
		}
	}

	stop(): void {
		if (!this.#started) return;
		this.#started = false;
		window.removeEventListener('online', this.#update);
		window.removeEventListener('offline', this.#update);
	}

	#update = (): void => {
		this.isOnline = navigator.onLine;
	};
}
