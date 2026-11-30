# Gallringsmodell — Norra Sverige (`Tall` & `Gran`)

Domänlogiken för gallringsbedömning ligger i [`app/src/lib/forestry/thinning.ts`](../app/src/lib/forestry/thinning.ts) som ren TypeScript utan DOM- eller webbläsarberoenden, och testas i [`thinning.test.ts`](../app/src/lib/forestry/thinning.test.ts).

---

## 1. Ingångsvärden och utdata

Funktionen `evaluateThinning(input: ThinningInput): ThinningAssessment` tar:

- `species`: `'tall' | 'gran'` (`TreeSpecies`)
- `dominantHeightM`: Övre höjd / medelhöjd $H$ i meter (standard i UI: `15,5 m`, justerbar `5,0–35,0 m` i steg om `0,5 m`)
- `basalArea`: Uppmätt grundyta $G = \text{treeCount} \cdot \text{BAF}$ i $\text{m}^2/\text{ha}$

Icke-finita (`NaN`, `Infinity`) eller negativa värden saneras till `0`. Alla returnerade mått avrundas till 1 decimal.

---

## 2. Ankerpunkter och styckvis linjär interpolation

Modellen baseras på Skogsstyrelsens gallringsmallar för Norra Sverige (bonitet ca T18–T22 / G18–G22) med två kurvor:

- **$G_{\text{max}}$ (Gallringsgräns):** Övre grundyta där gallring rekommenderas.
- **$G_{\text{target}}$ (Målgrundyta):** Rekommenderad kvarstående grundyta efter normal gallring.

| Höjd $H$ (m) | Tall $G_{\text{max}}$ | Tall $G_{\text{target}}$ | Gran $G_{\text{max}}$ | Gran $G_{\text{target}}$ |
| --- | --- | --- | --- | --- |
| `10` | `20.0` | `14.0` | `22.0` | `15.5` |
| `12` | `22.5` | `16.0` | `25.0` | `17.5` |
| `14` | `24.5` | `17.5` | `27.5` | `19.5` |
| `16` | `26.0` | `18.5` | `29.5` | `21.0` |
| `18` | `27.5` | `19.5` | `31.5` | `22.5` |
| `20` | `28.5` | `20.5` | `33.0` | `23.5` |
| `22` | `29.5` | `21.0` | `34.5` | `24.5` |
| `24` | `30.5` | `21.5` | `35.5` | `25.5` |

`interpolateThresholds(species, dominantHeightM)` hanterar höjder utanför tabellen enligt:
- **$H \le 10\text{ m}$:** Klämmer fast mot ankerpunkten vid `10 m`.
- **$10 < H < 24\text{ m}$:** Styckvis linjär interpolation mellan omslutande ankerpunkter.
- **$H \ge 24\text{ m}$:** Linjär extrapolering med lutningen från det översta intervallet (`22–24 m`).

---

## 3. Klassificeringsregler (`ThinningStatus`)

Beroende på höjd $H$ och uppmätt grundyta $G$ klassificeras provytan i ett av fem tillstånd:

| Status | Villkor | Etikett i UI (`badgeText`) | Uttagsberäkning |
| --- | --- | --- | --- |
| `'too_young'` | $H < 10\text{ m}$ | `RÖJNINGSFAS` | `0` (`0 %`) |
| `'mature_review'` | $H > 24\text{ m}$ | `HÖG BESTÅNDSHÖJD` | Om $G \ge G_{\text{max}}$: $G - G_{\text{target}}$, annars `0` |
| `'thinning_needed'` | $10 \le H \le 24\text{ m}$ och $G \ge G_{\text{max}}$ | `GALLRINGSBEHOV` | $\Delta G = \max(0, G - G_{\text{target}})$, $\text{pct} = \text{round}((\Delta G / G) \cdot 100)$ |
| `'approaching'` | $10 \le H \le 24\text{ m}$ och $G_{\text{max}} - 2{,}0 \le G < G_{\text{max}}$ | `NÄRA GALLRINGSGRÄNS` | `0` (`0 %`) |
| `'no_thinning'` | $10 \le H \le 24\text{ m}$ och $G < G_{\text{max}} - 2{,}0$ | `INGET GALLRINGSBEHOV` | `0` (`0 %`) |

`gaugeScaleMax` skalas dynamiskt (`Math.max(36, Math.ceil((Math.max(G, G_max) + 4) / 4) * 4)`) så att mätarnålen i [`ResultBottomSheet.svelte`](../app/src/lib/components/ResultBottomSheet.svelte) alltid ryms på skalan.
