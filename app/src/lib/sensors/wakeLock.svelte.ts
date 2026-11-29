/**
 * Screen Wake Lock: keeps the display on while the viewfinder is in use.
 *
 * The browser releases the lock whenever the page is hidden (tab switch, screen
 * off, app switcher), so we re-acquire it on `visibilitychange` for as long as
 * `enable()` is in effect. Unsupported browsers and refused requests (e.g. iOS
 * Low Power Mode, battery saver) fail silently.
 */
export class ScreenWakeLock {
	isSupported = $state(false);
	isActive = $state(false);

	#wanted = false;
	#sentinel: WakeLockSentinel | null = null;
	#pending = false;
	#listening = false;

	constructor() {
		this.isSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
	}

	enable(): void {
		this.#wanted = true;
		if (!this.isSupported) return;
		if (!this.#listening) {
			document.addEventListener('visibilitychange', this.#onVisibilityChange);
			this.#listening = true;
		}
		void this.#acquire();
	}

	disable(): void {
		this.#wanted = false;
		if (this.#listening) {
			document.removeEventListener('visibilitychange', this.#onVisibilityChange);
			this.#listening = false;
		}
		const sentinel = this.#sentinel;
		this.#sentinel = null;
		this.isActive = false;
		sentinel?.release().catch(() => {
			// Already released by the browser.
		});
	}

	#onVisibilityChange = (): void => {
		if (document.visibilityState === 'visible') void this.#acquire();
	};

	async #acquire(): Promise<void> {
		if (!this.#wanted || this.#sentinel || this.#pending) return;
		if (document.visibilityState !== 'visible') return;
		this.#pending = true;
		try {
			const sentinel = await navigator.wakeLock.request('screen');
			if (!this.#wanted) {
				// disable() was called while the request was in flight.
				await sentinel.release();
				return;
			}
			sentinel.addEventListener('release', () => {
				if (this.#sentinel === sentinel) {
					this.#sentinel = null;
					this.isActive = false;
				}
			});
			this.#sentinel = sentinel;
			this.isActive = true;
		} catch {
			// NotAllowedError (power saving, permissions policy) — not fatal.
			this.isActive = false;
		} finally {
			this.#pending = false;
		}
	}
}
