# Relaskop — Digitalt relaskop & gallringsstöd (`skog-grundyta`)

En offline-först Progressive Web App (PWA) för mobil grundytemätning (relaskopmätning) och direkt gallringsbedömning enligt gallringsmallar för **Norra Sverige**.

- **Live-app (GitHub Pages):** https://marcusholmgren.github.io/skog-grundyta/
- **Källkod:** https://github.com/marcusholmgren/skog-grundyta

---

## Översikt

Appen förvandlar telefonens bakre kamera och kompass till ett digitalt Bitterlich-relaskop för fältbruk utan mobiltäckning:

- **Kalibrerad relaskopspalt:** Visar en vinkelkalibrerad siktspalt för relaskopfaktor **BAF 1** (`1:50`) och **BAF 2** (`1:35,4`) ovanpå live-kamerabilden, inklusive A4-kalibrering på 1,0 meters avstånd.
- **360° svep-kompass:** Följer varvet runt provytan med startankrad ring och cirkulär EMA-utjämning (`DeviceOrientationEvent`), samt haptisk signal när varvet är slutet.
- **Gallringsmall Norra Sverige:** Beräknar grundyta ($G = n \cdot \text{BAF}$), rekommenderat uttag och status (`RÖJNINGSFAS`, `INGET GALLRINGSBEHOV`, `NÄRA GALLRINGSGRÄNS`, `GALLRINGSBEHOV`, `HÖG BESTÅNDSHÖJD`) för **Tall** och **Gran**.
- **Offline-lagring & GIS-export:** Sparar provytor med GPS-koordinater i `IndexedDB` (`relaskop-skog-db`) och exporterar till **GeoJSON (RFC 7946)** och svensk **CSV** (semikolon + decimalkomma).

---

## Teknikstack & Arkitektur

Applikationen ligger i `app/` och bygger en ren klientside-SPA (`ssr = false`, `prerender = true`) utan externa UI-ramverk eller sensorbibliotek:

| Del | Teknik / implementation |
| --- | --- |
| Ramverk | **Svelte 5** (`$state`, `$derived`, `$effect`, `$props`, runes-läge påtvingat) + **SvelteKit 3** (`@sveltejs/adapter-static`) |
| Språk & Stil | **TypeScript 6** (`strict: true`), **Tailwind CSS v4** (`@tailwindcss/vite`, `@tailwindcss/forms`, `@tailwindcss/typography`) |
| Typsnitt (offline) | Självhostade `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/chakra-petch` |
| PWA & Offline | `@vite-pwa/sveltekit` (Workbox `generateSW`, precachar hela app-skalet inkl. typsnitt och ikoner) |
| Web API:er | `getUserMedia`, `DeviceOrientationEvent`, `Geolocation.watchPosition`, `Screen Wake Lock`, `IndexedDB`, `Web Share API` |
| Tester & Kvalitet | **Vitest**, `svelte-check`, **ESLint** (`eslint-plugin-svelte`, `typescript-eslint`) |

### Katalogstruktur (`app/src/`)

```text
app/src/
├── app.html                          # HTML-skal, PWA-meta, manifest & ikoner
├── routes/
│   ├── +layout.ts                    # ssr = false, prerender = true
│   ├── +layout.svelte                # Självhostade typsnitt & SW-registrering
│   ├── +page.svelte                  # Huvudvy: kamera, HUD, sensorer & modaler
│   └── layout.css                    # Tailwind v4-tema & HUD-klasser
└── lib/
    ├── types.ts                      # Delade domäntyper (Species, BafFactor, SavePlotInput)
    ├── camera/
    │   ├── camera.svelte.ts          # CameraFeed (getUserMedia, spårstädning, visibilitychange)
    │   └── camera.test.ts
    ├── forestry/
    │   ├── optics.ts                 # Relaskopoptik, object-cover-beskärning & A4-kalibrering
    │   ├── optics.spec.ts
    │   ├── calibration.svelte.ts     # localStorage-backad linskalibrering
    │   ├── thinning.ts               # Gallringsmallar Norra Sverige (Tall & Gran)
    │   ├── thinning.test.ts
    │   └── thinningStyles.ts         # Statusfärger för UI
    ├── sensors/
    │   ├── heading.ts                # Ren riktningsmatte: CircularEma, Euler-projektion, SweepAccumulator
    │   ├── heading.spec.ts
    │   ├── compass.svelte.ts         # DeviceOrientationEvent + iOS requestPermission + simulering
    │   ├── compass.test.ts
    │   ├── geolocation.svelte.ts     # watchPosition & maxålder för provytefix
    │   ├── network.svelte.ts         # navigator.onLine + SW-redo-status
    │   └── wakeLock.svelte.ts        # Screen Wake Lock med återtagning vid visibilitychange
    ├── storage/
    │   ├── plotsDb.ts                # Typad IndexedDB-wrapper (relaskop-skog-db)
    │   ├── plotsDb.test.ts
    │   ├── plotStore.svelte.ts       # Reaktiv lista över sparade provytor
    │   ├── exportPlots.ts            # GeoJSON (RFC 7946) & svensk CSV + Web Share / nedladdning
    │   └── exportPlots.test.ts
    └── components/                   # TopStatusBar, CompassArc, RelascopeReticle, ControlDeck,
                                      # CalibrationModal, ResultBottomSheet, SavedPlotsModal
```

---

## Kom igång lokalt

### Förutsättningar

- **Node.js 24** (samma version som används i CI-pipelinen i `.github/workflows/deploy.yml`)
- **npm**

### Installation & utvecklingsserver

Alla npm-kommandon körs från `app/`-katalogen:

```sh
cd app
npm install
npm run dev
```

Öppna `http://localhost:5173` i webbläsaren.

---

## Testa mobilkameran och kompassen lokalt (HTTPS)

Moderna mobilwebbläsare (iOS Safari och Android Chrome) kräver **HTTPS** för `navigator.mediaDevices.getUserMedia` och `DeviceOrientationEvent` på andra adresser än `localhost`.

### Alternativ A: Exponera via tunnel med HTTPS (snabbast)

1. Starta Vite med `--host`:
   ```sh
   cd app
   npm run dev -- --host
   ```
2. Öppna en HTTPS-tunnel till port `5173` (t.ex. med Cloudflare Tunnel eller Tailscale):
   ```sh
   cloudflared tunnel --url http://localhost:5173
   # eller med Tailscale:
   tailscale serve https / http://localhost:5173
   ```
3. Öppna den genererade `https://...`-adressen på mobilen. På iOS behöver du trycka på knappen **Aktivera kompass** för att godkänna `DeviceOrientationEvent.requestPermission()`.

### Alternativ B: Simulering på dator (utan HTTPS/sensorer)

Om kamera eller kompass saknas eller nekas går appen automatiskt (eller via knappen **Simulerat läge**) in i simulerat läge:
- Bakgrunden visar en statisk boreal skogsbild (`static/forest-bg.png`).
- Längst upp visas reglaget **DEV KOMPASS** (`0°–360°`). Du kan även stega riktningen `±10°` med tangentbordets **vänster-/högerpil** (`ArrowLeft` / `ArrowRight`).

---

## Tester & Bygge

Kör samtliga kontroller från `app/`:

```sh
npm test          # Kör alla enhetstester med Vitest (vitest --run)
npm run check     # Kör svelte-kit sync + svelte-check (TypeScript & Svelte 5)
npm run lint      # Kör ESLint (eslint-plugin-svelte + typescript-eslint)
npm run build     # Bygger statisk produktionsapp + Workbox Service Worker till app/build/
npm run preview   # Förhandsgranskar det färdiga bygget lokalt
```

### GitHub Pages & Subpath-routing (`/skog-grundyta/`)

- I [app/vite.config.ts](app/vite.config.ts) sätts `BASE_PATH` automatiskt till `/skog-grundyta` när `GITHUB_ACTIONS=true` (och `''` lokalt).
- `APP_ROOT` (`/skog-grundyta/`) styr både SvelteKit `paths.base` och PWA-manifestets `id`, `start_url` och `scope`, samt Workbox `navigateFallback`.
- Vid push till `main` kör [.github/workflows/deploy.yml](.github/workflows/deploy.yml) `npm ci`, `npm run check`, `npm run lint`, `npm test`, `npm run build` och laddar upp `app/build` till GitHub Pages.

---

## Vidare läsning

- [Optik, object-cover-beskärning & A4-kalibrering](docs/optics-and-calibration.md)
- [Gallringsmallar för Norra Sverige (Tall & Gran)](docs/thinning-model.md)
- [Sensorer, offline-lagring (IndexedDB) & GIS-export](docs/sensors-and-offline.md)
