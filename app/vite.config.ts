import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { withPwa } from '@vite-pwa/sveltekit';

/**
 * GitHub Pages serves the app from https://marcusholmgren.github.io/skog-grundyta/.
 * Production builds in GitHub Actions use that subpath; local `vite dev` / `vite build`
 * stay at `/`. Override with `BASE_PATH=/something npm run build` if the repo is renamed.
 * SvelteKit owns the base path (`kit.paths.base`, no trailing slash) — do not set Vite's `base`.
 */
const BASE_PATH = (process.env.BASE_PATH ?? (process.env.GITHUB_ACTIONS ? '/skog-grundyta' : '')) as
	| ''
	| `/${string}`;
/** Manifest URLs need the trailing slash: `/skog-grundyta/` (or `/` locally). */
const APP_ROOT = `${BASE_PATH}/`;

const THEME = '#0f172a';

export default defineConfig({
	plugins: [
		tailwindcss(),
		// `withPwa` wraps and runs the `sveltekit()` plugin (@vite-pwa/sveltekit v2 for Kit 3).
		withPwa(
			{
				compilerOptions: {
					// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				// Pure client-side SPA: prerendered shell + 404.html fallback (GitHub Pages
				// serves 404.html for unknown paths). See src/routes/+layout.ts.
				adapter: adapter({
					pages: 'build',
					assets: 'build',
					fallback: '404.html',
					strict: true
				}),
				// Root-relative asset URLs: 404.html is served at arbitrary depths on Pages,
				// where relative `./_app/...` paths would break.
				paths: { base: BASE_PATH, relative: false }
			},
			{
				registerType: 'autoUpdate',
				// Registered manually in +layout.svelte (no index.html to inject into).
				injectRegister: false,
				scope: APP_ROOT,
				base: APP_ROOT,
				manifest: {
					id: APP_ROOT,
					name: 'Relaskop — Gallringsstöd',
					short_name: 'Relaskop',
					description: 'Digitalt relaskop och gallringsmall för skogsbruk i norra Sverige',
					lang: 'sv',
					start_url: APP_ROOT,
					scope: APP_ROOT,
					display: 'standalone',
					orientation: 'portrait',
					theme_color: THEME,
					background_color: THEME,
					categories: ['utilities', 'productivity'],
					// Relative to the manifest URL, so they follow the base path.
					icons: [
						{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
						{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
						// Full-bleed background with artwork inside the 80% safe zone.
						{ src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
						{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
					]
				},
				// `generateSW` replaces the deprecated `workbox` key in @unplugin-pwa (same Workbox options).
				generateSW: {
					// The entire app shell, fonts and icons — the app must boot with zero signal.
					// Globs run inside .svelte-kit/output; prefixing client/ and prerendered/ stops the
					// SvelteKit integration from appending its own (overlapping) default patterns.
					globPatterns: [
						'client/**/*.{js,css,ico,png,svg,woff2,webmanifest}',
						'prerendered/**/*.html'
					],
					// Offline navigations get the prerendered shell (index.html, always HTTP 200).
					// Deliberately NOT 404.html: servers (incl. `vite preview`, possibly Pages) answer it
					// with status 404, which makes Workbox abort the whole service worker install.
					navigateFallback: APP_ROOT,
					cleanupOutdatedCaches: true,
					clientsClaim: true,
					skipWaiting: true
				}
			}
		)
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
