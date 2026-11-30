# Sensorer, offline-lagring (`IndexedDB`) & GIS-export

Appen använder uteslutande inbyggda Web API:er utan externa sensor- eller databasbibliotek.

---

## 1. Kamera (`CameraFeed` i `src/lib/camera/camera.svelte.ts`)

- Anropar `navigator.mediaDevices.getUserMedia` med `{ facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, audio: false }`.
- **Spårstädning & race-skydd:** En `#generation`-räknare ökas vid varje `start()`, `simulate()` och `stop()`. Om användaren stänger eller byter läge medan behörighetsdialogen är öppen stoppas inkommande `MediaStreamTrack`-instanser omedelbart.
- **Bakgrundsåterhämtning:** När appen ligger i `'live'`-läge lyssnar `CameraFeed` på `document` `visibilitychange`. Om något videospår inte längre har `readyState === 'live'` när användaren återvänder startas kameran om automatiskt; annars anropas `video.play()` vid pausad uppspelning.
- **`<video>`-attribut:** [`+page.svelte`](../app/src/routes/+page.svelte) binder strömmen via Svelte 5 `@attach camera.attach` med `autoplay`, `playsinline`, `muted` och `disablepictureinpicture` för iOS Safari.

---

## 2. Kompass & 360°-svep (`heading.ts` & `compass.svelte.ts`)

### Riktning från sensorer
`CompassSensor` prioriterar:
1. **iOS Safari:** `deviceorientation` med `webkitCompassHeading` (ignorerar okalibrerade värden där `webkitCompassAccuracy < 0`). Kräver användargest via knappen **Aktivera kompass** som anropar `DeviceOrientationEvent.requestPermission()` synkront före `await`.
2. **Android / Chromium:** `deviceorientationabsolute` (eller `deviceorientation` med `absolute === true`), där `headingFromEuler(alpha, beta, gamma, screenAngle)` projicerar bakre kameraaxeln ($-Z$) på horisontalplanet via rotationsmatrisen $R_z(\alpha) R_x(\beta) R_y(\gamma)$ för att undvika gimbal lock när telefonen hålls upprätt. När telefonen ligger plattare än ~30° (`CAMERA_AXIS_MIN_HORIZONTAL = 0.5`) sker övergång till skärmens övre kant (`360 - alpha + screenAngle`).
3. **Simulering:** Om inget absolut värde inkommit inom `1500 ms` (`SENSOR_TIMEOUT_MS`), eller om kompass saknas/nekas, aktiveras simuleringsläge.

### Utjämning & varvspårning
- **`CircularEma`:** Tidsbaserat exponentiellt glidande medelvärde på enhetscirkeln ($\tau = 180\text{ ms}$, `dt` klämd till `1000 ms`) så att omslag `359° → 1°` flyttar sig `+2°` utan att svänga runt `180°`.
- **`SweepAccumulator`:** Summerar teckensatta kortaste vinkeldifferenser (`shortestAngleDelta`). `hasCompletedSweep` låses till `true` när `sweepProgressDeg >= 360` och nollställs endast vid `resetSweep()`, så att små rörelser tillbaka runt `360°` inte utlöser upprepade vibrationer (`navigator.vibrate`).

---

## 3. GPS, Wake Lock & Nätverksstatus

- **`GeolocationService` (`geolocation.svelte.ts`):** Kör `navigator.geolocation.watchPosition` (`enableHighAccuracy: true`, `maximumAge: 5000`, `timeout: 15000`) och städar med `clearWatch` vid unmount eller `PERMISSION_DENIED`. Vid sparning av provyta returnerar `fixForPlot()` `null` om senaste fix är äldre än `MAX_FIX_AGE_FOR_PLOT_MS` (`120 000 ms`) så att gamla koordinater inte felaktigt taggas på en ny provyta under tätt krontak.
- **`ScreenWakeLock` (`wakeLock.svelte.ts`):** Aktiveras när `camera.isLive` är sant och återtar låset automatiskt vid `visibilitychange` när fliken blir synlig igen.
- **`NetworkStatus` (`network.svelte.ts`):** Kombinerar `navigator.onLine` och `navigator.serviceWorker.ready` för att visa `Offline (Redo)` i [`TopStatusBar.svelte`](../app/src/lib/components/TopStatusBar.svelte).

---

## 4. Offline-lagring i `IndexedDB` (`plotsDb.ts` & `plotStore.svelte.ts`)

Provytor sparas lokalt i `IndexedDB` utan externa beroenden:

- **Databas:** `relaskop-skog-db` (version `1`)
- **Object store:** `plots` med `keyPath: 'id'` (RFC 4122 v4 UUID via `newPlotId()`) och index `createdAt`.
- **Snapshot:** `savePlot()` serialiserar via `JSON.parse(JSON.stringify(plot))` innan `store.put(...)` så att Svelte 5 `$state`-proxyobjekt inte orsakar `DataCloneError`.
- **Persistens:** `PlotStore.add()` anropar `navigator.storage.persist()` (best effort) efter första sparade provytan.

---

## 5. GIS- & kalkylblads-export (`exportPlots.ts`)

All serialisering sker i rena funktioner ([`exportPlots.test.ts`](../app/src/lib/storage/exportPlots.test.ts)):

- **GeoJSON (RFC 7946):** `plotsToGeoJson()` producerar en `FeatureCollection` med `[longitude, latitude]` (6 decimaler $\approx 0{,}1\text{ m}$) och platta `properties` för QGIS/ArcGIS. Provytor utan GPS får `geometry: null` som standard (kan filtreras med `includeUnlocated: false`).
- **CSV (svensk Excel-standard):** `plotsToCsv()` använder UTF-8 BOM (`\uFEFF`), semikolon (`;`) som avgränsare, decimalkomma (`,`), `CRLF`-radbrytningar och RFC 4180-citering. Fritext i `note` skyddas dessutom mot formelinjektion (`^[=+\-@\t\r]`).
- **Nedladdning på mobil/dator:** `downloadPlots()` använder `navigator.share({ files })` när `navigator.canShare({ files })` stöds (för att undvika blob-låsning i iOS fristående PWA-läge) och faller annars tillbaka på `<a download>` med fördröjd `URL.revokeObjectURL`.
