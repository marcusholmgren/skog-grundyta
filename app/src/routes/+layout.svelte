<script lang="ts">
	import { onMount } from 'svelte';
	import type { LayoutProps } from './$types';

	// Self-hosted fonts (latin subset covers å/ä/ö) so they are precached for offline use.
	import '@fontsource/inter/latin-400.css';
	import '@fontsource/inter/latin-500.css';
	import '@fontsource/inter/latin-600.css';
	import '@fontsource/inter/latin-700.css';
	import '@fontsource/inter/latin-800.css';
	import '@fontsource/jetbrains-mono/latin-400.css';
	import '@fontsource/jetbrains-mono/latin-500.css';
	import '@fontsource/jetbrains-mono/latin-700.css';
	import '@fontsource/jetbrains-mono/latin-800.css';
	import '@fontsource/chakra-petch/latin-500.css';
	import '@fontsource/chakra-petch/latin-600.css';
	import '@fontsource/chakra-petch/latin-700.css';
	import './layout.css';

	let { children }: LayoutProps = $props();

	onMount(() => {
		if (!('serviceWorker' in navigator)) return;
		// autoUpdate: a new version installs in the background and takes over on next load;
		// offline, the precached shell is served immediately.
		void import('virtual:pwa-register')
			.then(({ registerSW }) => registerSW({ immediate: true }))
			.catch((err: unknown) => console.warn('Service worker registration failed', err));
	});
</script>

{@render children()}
