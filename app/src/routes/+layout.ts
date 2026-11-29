// Pure client-side app: camera, sensors, IndexedDB and localStorage are browser-only.
// The root page is prerendered as an empty shell (index.html) so GitHub Pages and the
// service worker serve it with a 200; any other path falls back to 404.html.
export const ssr = false;
export const prerender = true;
