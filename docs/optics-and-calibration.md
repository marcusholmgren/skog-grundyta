# Optik, `object-cover`-beskärning & A4-kalibrering

All optisk matematik är isolerad som rena TypeScript-funktioner utan DOM-beroenden i [`app/src/lib/forestry/optics.ts`](../app/src/lib/forestry/optics.ts), och testas i [`optics.spec.ts`](../app/src/lib/forestry/optics.spec.ts).

---

## 1. Relaskopets vinkelgeometri ($k \in \{1, 2\}$)

Ett Bitterlich-relaskop räknar in varje stam vars skenbara vinkelbredd överstiger en kritisk vinkel $\alpha$. För grundytefaktor (relaskopfaktor) $k$ ($\text{m}^2/\text{ha}$ per inräknat träd) gäller för en stam med brösthöjdsdiameter $D$ på horisontellt avstånd $R$:

$$\sin\!\left(\frac{\alpha}{2}\right) = \frac{D / 2}{R} = \frac{\sqrt{k}}{100}$$

Det motsvarar spaltförhållandet (`bafWidthRatio`):

$$\frac{w}{d} = 2 \sin\!\left(\frac{\alpha}{2}\right) = \frac{\sqrt{k}}{50}$$

| Relaskopfaktor ($k$) | Spaltförhållande ($w/d$) | Kritisk vinkel ($\alpha$) |
| --- | --- | --- |
| **BAF 1** (`1`) | `1 : 50` ($0{,}0200$) | $\approx 1{,}1459^\circ$ |
| **BAF 2** (`2`) | `1 : 35,36` ($\approx 0{,}02828$) | $\approx 1{,}6206^\circ$ |

I `optics.ts` beräknas halva vinkeln exakt via `bafHalfAngleRad(baf) = Math.asin(Math.sqrt(baf) / 100)`.

---

## 2. Från synfält (FOV) till spaltbredd i CSS-pixlar

För en rätlinjig kamera (pinhole-modell) är avståndet från bildens mitt på sensorn/skärmen proportionellt mot $\tan(\theta)$. Om den synliga horisontella bredden på skärmen är $W_{\text{px}}$ och det synliga horisontella synfältet över just den bredden är $\text{FOV}_h$, gäller:

$$\text{gapPx} = W_{\text{px}} \cdot \frac{\tan(\alpha / 2)}{\tan(\text{FOV}_h / 2)}$$

Detta implementeras i `gapPx({ viewportWidthPx, horizontalFovDeg, baf })`.

I [`RelascopeReticle.svelte`](../app/src/lib/components/RelascopeReticle.svelte) ritas siktlinjerna med `border-x-2` (`LINE_PX = 2`) under `box-sizing: border-box`. Komponentens yttre bredd sätts till `gapPx + 2 * LINE_PX` så att den fria inneröppningen mellan siktlinjernas innerkanter är exakt `gapPx`.

---

## 3. Hantering av `object-fit: cover` och orientering

Mobilkamerans ström (`frame`: `videoWidth × videoHeight`, t.ex. `1080 × 1920` i porträtt) har ofta ett annat sidförhållande än webbläsarens vy (`viewport`: t.ex. `390 × 844`). Eftersom `<video>`-elementet använder `object-fit: cover` beskärs bilden på bredden eller höjden.

För att kalibreringen ska överleva skärmrotation och olika skärmstorlekar lagras **linsens FOV längs kameraramens långa axel** (`horizontalFovDeg` i `LensCalibration`, standard `DEFAULT_LENS_FOV_DEG = 65°`, tillåtet intervall `[45°, 90°]`):

1. **`frameWidthTanHalf(lensFovDeg, frame)`:** Skalar $\tan(\text{lensFovDeg} / 2)$ med `frame.width / Math.max(frame.width, frame.height)` för att få hela kameraramens horisontella tangent.
2. **`coverVisibleWidthFraction({ viewport, frame })`:** Beräknar skalningsfaktorn `scale = Math.max(viewport.width / frame.width, viewport.height / frame.height)` och andelen av ramens bredd som faktiskt syns:
   $$f_{\text{vis}} = \frac{\text{viewport.width}}{\text{frame.width} \cdot \text{scale}}$$
3. **`visibleHorizontalFovDeg(lensFovDeg, geometry)`:** Multiplicerar tangenten med $f_{\text{vis}}$ och inverterar med $2\arctan(\cdot)$ för att få det exakta synliga horisontella synfältet $\text{FOV}_h$ som matas in i `gapPx()`.

När ingen aktiv videoström finns (simulerat läge eller innan `loadedmetadata`) faller `resolveFrame()` tillbaka till ett antaget `16:9`-format orienterat som vyn (`1080 × 1920` i porträtt, `1920 × 1080` i landskap).

---

## 4. A4-kalibrering på 1,0 meters avstånd

För att eliminera tillverkarskillnader i lins-FOV kan användaren kalibrera mot ett stående ISO 216 A4-papper ($210 \times 297\text{ mm}$) hållet exakt $d = 1000\text{ mm}$ framför kameran ([`CalibrationModal.svelte`](../app/src/lib/components/CalibrationModal.svelte)):

1. Papprets uppmätta bredd i CSS-pixlar är $a_{\text{px}}$ (`a4PortraitWidthPx`).
2. Det synliga horisontella synfältet löses ut via `fovFromA4PortraitWidth`:
   $$\tan\!\left(\frac{\text{FOV}_h}{2}\right) = \frac{210}{1000} \cdot \frac{W_{\text{px}}}{2 \cdot a_{\text{px}}}$$
3. `lensFovFromVisibleFovDeg` inverterar `object-fit: cover`-beskärningen tillbaka till linsens långaxliga FOV.

Kalibreringsmodalen lagrar `candidateFov` (grader) som primärt tillstånd och härleder pixelbredden `spanPx` reaktivt från aktuell `geometry`, så att eventuell ändring av `frameSize` eller fönsterstorlek inte förskjuter kalibreringen. Resultatet sparas i `localStorage` under nyckeln `grundyta.calibration.v1` via [`calibration.svelte.ts`](../app/src/lib/forestry/calibration.svelte.ts).
