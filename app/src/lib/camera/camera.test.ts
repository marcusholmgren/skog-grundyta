import { afterEach, describe, expect, it, vi } from 'vitest';
import { CameraFeed } from './camera.svelte.ts';

describe('CameraFeed', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('reports unsupported when navigator.mediaDevices is unavailable', async () => {
		vi.stubGlobal('navigator', {});
		const camera = new CameraFeed();
		await camera.start();
		expect(camera.status).toBe('error');
		expect(camera.error?.kind).toBe('unsupported');
	});

	it('stops resolved MediaStreamTracks immediately if stop() is called while getUserMedia is pending', async () => {
		const stopTrack = vi.fn();
		const fakeStream = {
			getTracks: () => [{ stop: stopTrack }],
			getVideoTracks: () => []
		} as unknown as MediaStream;

		let resolveStream!: (s: MediaStream) => void;
		const getUserMedia = vi.fn(
			() =>
				new Promise<MediaStream>((resolve) => {
					resolveStream = resolve;
				})
		);
		vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });

		const camera = new CameraFeed();
		const pending = camera.start();
		expect(camera.status).toBe('requesting');

		// User cancels/unmounts before permission prompt resolves
		camera.stop();
		expect(camera.status).toBe('idle');

		resolveStream(fakeStream);
		await pending;

		expect(stopTrack).toHaveBeenCalledTimes(1);
		expect(camera.status).toBe('idle');
		expect(camera.stream).toBeNull();
	});
});
