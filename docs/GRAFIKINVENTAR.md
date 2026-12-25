# Grafikinventar

Das Paket enthält **keine Rastergrafiken**; alles wird zur Laufzeit gezeichnet (`docs/bilder/` enthält nur Prüfbilder):

| Element | Datei | Vorlage → größte Darstellung | Verhältnis | Herkunft |
|---|---|---|---|---|
| Blitz-Cluster | `lightning/cluster-renderer.js` | je Bildschirmpixel gerechnet (Shader), bis 58 CSS-px | jede Dichte | Aufbau nach GewitterRadar (Christian Köhler) |
| Ziffern der Cluster | `cluster-renderer.js` | 72 px → höchstens 13,6 CSS-px | 5,3× | Systemschrift, zur Laufzeit |
| Einzelblitze (X, +, Stern) | `lightning/strike-renderer.js` | je Bildschirmpixel gerechnet | jede Dichte | nach GewitterRadar |
| Gefahrenzeichen, Plaketten | `layers/icons.js` | Canvas ×4 | 4× | eigen |
| Pegel, Messpunkte, Wind | `layers/icons.js` | 96 px → 24 CSS-px (bis 31 bei starkem Wind) | 4× (Wind bei Sturm 3,1×) | eigen |
| Warnschraffuren | `layers/warnings.js` | 128 px → 32 CSS-px | 4× | eigen, Code |
| Radien und Aura | `layers/observation.js`, `radius-aura.js` | Geometrie | jede Dichte | Kennlinie nach GewitterRadar |
| Räumliche Blitze | `fx/bolt.js` | Geometrie | jede Dichte | eigen, illustrativ |
| Volumenwolken | `layers/clouds.js` | 0,4–1,75× CSS je Stufe, ruhend über mehrere Bilder verfeinert | adaptiv, **keine** 4×-Vorlage | eigen, illustrativ |
| Isobaren, Fronten, Frontsymbole | `synoptic/symbols.js` | Geometrie | jede Dichte | eigen, übliche Kartenzeichen |
| Isobarenzahlen, H/T, Windfiedern | `layers/icons.js` | Canvas ×4 | 4× | eigen |
| Strömungspfeil, Wegpunkte | `layers/synoptic.js`, `track.js` | Canvas ×4 | 4× | eigen |
| Führungslinie der Cluster | `lightning/cluster-renderer.js` | je Bildschirmpixel gerechnet | jede Dichte | eigen |
| Symbole der Ansichts- und Zeitleiste | `ui/*.js` | SVG | jede Dichte | eigen |
| Geländeschummerung (nur Labor/Offline) | `fixtures/geo/relief-europe.webp` | 4096×3907 für 74°×39° | Überblicksgrafik bis etwa Zoom 7, **nicht** 4× | Natural Earth, gemeinfrei |
| Standortmarker | `pme.css` | CSS | jede Dichte | vorläufig |

Prüfsummen: Da keine Bilddateien ausgeliefert werden, stehen die SHA-256-Werte der erzeugenden Quelltexte im Paketmanifest (`scripts/build.py`).

**Nicht übernommen** (Freigabe für das öffentliche Repo offen): Premium-Standortmarker, Wetterembleme, Chevron, Close-X, Info-i, Eye-Icon, GewitterRadar-Blitzgrafik, CK-Logo. Anwendungen sollen sie über ein eigenes Grafikpaket einbringen (Schnittstelle: TODO).

Die Bilder und Filme in `docs/bilder/` sind Labor-Aufnahmen, je Version in einem eigenen Ordner, und gehören nicht zum Paket.
