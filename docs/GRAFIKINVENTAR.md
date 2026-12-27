# Grafikinventar

Das Paket enthält **keine Rastergrafiken**; alles wird zur Laufzeit gezeichnet (`docs/bilder/` enthält nur Prüfbilder):

| Element | Datei | Vorlage → größte Darstellung | Verhältnis | Herkunft |
|---|---|---|---|---|
| Blitz-Cluster | `lightning/cluster-renderer.js` | je Bildschirmpixel gerechnet (Shader), bis 58 CSS-px | jede Dichte | Aufbau nach GewitterRadar (Christian Köhler) |
| Ziffern der Cluster | `cluster-renderer.js` | 72 px → höchstens 13,6 CSS-px | 5,3× | Systemschrift, zur Laufzeit |
| Einzelblitze (X, +, Stern) | `lightning/strike-renderer.js` | je Bildschirmpixel gerechnet | jede Dichte | nach GewitterRadar |
| Gefahrenzeichen, Plaketten | `layers/icons.js` | Canvas ×4 | 4× | eigen |
| Pegel | `layers/icons.js` | 96 px → 24 CSS-px | 4× | eigen |
| Wetterembleme (Blitzeis, Glätte, gefrierender Regen, Schnee, Frost, Nebel, unauffällig, unbekannt) | `layers/icons.js` (`conditionIcon`) | 112 px → 28 CSS-px | 4× | eigen, Zeichen wie auf den Warnplaketten |
| Messwerte unter Messstellen | `layers/icons.js` (`chipImage`) | Canvas ×4 | 4× | eigen |
| Radarkacheln | `layers/radar-tiles.js` | Auflösung des Anbieters | Messbild, **nicht** hochgerechnet | Anbieter laut Quellenangabe |
| Verlaufsbild | `ui/series-chart.js` | SVG | jede Dichte | eigen |
| Wind | `layers/icons.js` | 144 px → 24 CSS-px, bei Sturm bis 31 | 6×, bei Sturm 4,6× | eigen |
| Warnschraffuren | `layers/warnings.js` | 128 px → 32 CSS-px | 4× | eigen, Code |
| Radien und Aura | `layers/observation.js`, `radius-aura.js` | Geometrie | jede Dichte | Kennlinie nach GewitterRadar |
| Räumliche Blitze | `fx/bolt.js`, `lightning/strike-effects.js` | Geometrie | jede Dichte | eigen, illustrativ |
| Blitzlicht in der Wolke | `layers/cloud-shader.js` | halbe Auflösung der Wolkenstufe | adaptiv, **keine** 4×-Vorlage | eigen, illustrativ |
| Himmel, Dunst, Wasserglanz | `layers/horizon.js`, `water.js` | je Bildschirmpixel gerechnet | jede Dichte | eigen, illustrativ |
| Windströmung (Partikel) | `layers/wind.js` | Leinwand bis 2× | adaptiver Effekt, **keine** 4×-Vorlage | eigen |
| Schalterblock | `ui/effects-panel.js` | CSS | jede Dichte | eigen |
| Volumenwolken | `layers/clouds.js` | 0,4–1,75× CSS je Stufe, ruhend über mehrere Bilder verfeinert | adaptiv, **keine** 4×-Vorlage | eigen, illustrativ |
| Isobaren, Fronten, Frontsymbole | `synoptic/symbols.js` | Geometrie | jede Dichte | eigen, übliche Kartenzeichen |
| Isobarenzahlen, H/T, Windfiedern | `layers/icons.js` | Canvas ×4 | 4× | eigen |
| Strömungspfeil, Wegpunkte | `layers/synoptic.js`, `track.js` | Canvas ×4 | 4× | eigen |
| Führungslinie der Cluster | `lightning/cluster-renderer.js` | je Bildschirmpixel gerechnet | jede Dichte | eigen |
| Symbole der Ansichts- und Zeitleiste | `ui/*.js` | SVG | jede Dichte | eigen |
| Geländeschummerung (nur Labor/Offline) | `fixtures/geo/relief-europe.webp` | 4096×3907 für 74°×39° | Überblicksgrafik bis etwa Zoom 7, **nicht** 4× | Natural Earth, gemeinfrei |
| Höhen für Schummerung und 3D (nur Labor) | `fixtures/dem/` | Deutschland 200 m, außerhalb rund 900 m; Kachelstufen 3–8 | Messraster, **nicht** 4×, bewusst nicht geschärft | DGM200 (BKG), NASA SRTM30 |
| Standortmarker | `pme.css` | CSS | jede Dichte | vorläufig |

Prüfsummen: Da keine Bilddateien ausgeliefert werden, stehen die SHA-256-Werte der erzeugenden Quelltexte im Paketmanifest (`scripts/build.py`).

**Nicht übernommen** (Freigabe für das öffentliche Repo offen): Premium-Standortmarker, Wetterembleme, Chevron, Close-X, Info-i, Eye-Icon, GewitterRadar-Blitzgrafik, CK-Logo. Anwendungen sollen sie über ein eigenes Grafikpaket einbringen (Schnittstelle: TODO).

Die Bilder und Filme in `docs/bilder/` sind Labor-Aufnahmen, je Version in einem eigenen Ordner, und gehören nicht zum Paket.
