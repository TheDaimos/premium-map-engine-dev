# API (Vertrag 1.0.0, DEV – noch änderbar)

```js
import maplibregl from './vendor/maplibre/maplibre-gl.mjs';     // oder: import * as maplibregl
import { createPremiumMap, createTimeline } from './src/index.js';
maplibregl.setWorkerUrl(new URL('./vendor/maplibre/maplibre-gl-worker.mjs', import.meta.url).href);

const map = createPremiumMap({
  maplibre: maplibregl, container: 'karte', themeId: 'mitternacht',
  base: 'openfreemap',            // oder 'offline' mit geoBase
  center: [8.48, 53.33], zoom: 7, radiusKm: 50,
});
map.addLayer('warnungen', { type: 'warnings', data: featureCollection,
  meta: { title: 'DWD-Warnungen', semantics: 'official_warning', source: 'DWD', validAt } });
map.updateLayer('warnungen', { data: neu });
map.destroy();
```
Zusätzlich nötig: `vendor/maplibre/maplibre-gl.css` und `src/pme.css`; im Shadow DOM über `ensureStyles(shadowRoot, [adressen])`.

Weitere Optionen: `pixelRatio` (begrenzt die Zeichenfläche, z. B. 2), `antialias: 'auto' | true | false` (Vorgabe `auto`: ab doppelter Pixeldichte aus), `interactive`, `lighting`, `dem`, `scene`.

## Methoden
`setCamera` `getCamera` `getBounds` `fitBounds` `fitRadius` `recenter` `setViewMode(flat|tilt|perspective|atmosphere|horizon)` · `setReference` `setObservationRadius` `setRadii({observation, storm, danger, aura})` · `setLighting(auto|day|golden|dusk|night|storm|overcast, {altitudeDeg, azimuthDeg}?)` `getLight()` · `setScene({terrain, exaggeration, shading, shadingStrength, water})` `getScene()` · `setBaseMap({country, state, district, labels, occlude})` `getBaseMap()` (Grenzen und Ortsnamen, übersteht Stilwechsel; `occlude`: bei geneigter Karte verdecken Wolken die Ortsnamen dahinter, Vorgabe aus) · `addLayer` `updateLayer` `setLayerVisible` `setLayerOpacity` `moveLayer` `removeLayer` `hasLayer` `listLayers` · `setTheme(id, base?)` · `applyView(id, {camera, overrides})` `getCapabilities()` `inspect(lngLat)` `sampleRadar(bounds, {id, width, height})` `snapshot({width, height})` · `getDiagnostics` `resetDiagnostics` `resize` `destroy`

`aura`: `{width: 15–60, intensity: 0–70}` oder `false`.

### Cluster-Navigation
| Aufruf | Wirkung |
|---|---|
| `getClusters()` | sichtbare Cluster, nächster zuerst: `id, order, count, center, bounds, distance, active, extreme, state, fresh, recent, memberIds` |
| `selectCluster(id\|null)` `getSelectedCluster()` | Auswahl; sie folgt ihren Blitzen über neue Daten und Zoomwechsel |
| `stepCluster(+1\|−1, {focus})` | Durchlauf mit fester Reihenfolge und Anzahl, liefert `index` und `total` |
| `endClusterBrowse()` | Durchlauf beenden |
| `focusCluster(id)` | Kamera auf den Cluster, höchstens bis zur Fokusstufe des Profils |
| `getLightningCounts()` | `delivered, clustered, individual, duplicates, invalid` |

## Ereignisse (`map.on`)
`ready`, `layers`, `theme`, `camera`, `error`, `context` (`lost`/`restored`), `clusters`, `cluster-select`, `view`, `rejected` (nicht darstellbare Warnungen mit Grund – bitte als Text zeigen), `select` (`{lngLat, hits[{layer, properties, detail}]}`). `detail` hat je Objektart feste Felder; fehlende Angaben sind `null` (`core/details.js`).

## Meta je Layer
`title`, `source`, `semantics` (`official_warning|observation|forecast|stylized|simulation`), `quality` (`ok|stale|partial|missing`), `validAt`, `issuedAt`, `coverage`, `legend`. Ohne Angabe gilt `simulation`.

## Layertypen und Daten
| Typ | Daten | Optionen |
|---|---|---|
| `precipitation` | `{west,south,east,north,width,height,values,unit:'mm/h'}`; `null` = keine Abdeckung; optional `noEcho` (vereinbarter Wert) oder `{tiles:[Raster,…]}` | `mode: soft\|precise\|smooth` (`smooth` = interpolierte Darstellung), `radius`, `scale` |
| `radar-tiles` | Kacheln einer oder mehrerer Quellen, siehe [Radarkacheln](#radarkacheln) | `load` (Pflicht), `mode: soft\|precise` |
| `warnings` | GeoJSON-Flächen: `level 1–4`, `phenomenon`, `onset`, `expires`, `headline`, `description`, `instruction` | `now`, `showExpired` (Historie), `unrated` (Warnung ohne Stufenangabe grau zeichnen; Vorgabe aus), `patterns: selected\|always` |
| `water-sections` | GeoJSON-Linien: `basis: official_warning\|official_section`, `status: confirmed\|forecast`, `water: river\|coast` | |
| `gauges` | GeoJSON-Punkte: `level`, `unit`, `datum`, `trend`, `time`, `forecast`, `forecastAt`, `classification`, `sourceHealth` | `stale` |
| `lightning` | GeoJSON-Punkte: `id`, `time` (ISO oder ms), `distance` (km), `danger` (von der Anwendung); neben `features` optional `activity`, siehe [Atmosphärische Blitze](#atmosphärische-blitze); optional `strikeType: ic\|cc\|cg` und Zuordnung, siehe [Blitzarten](#blitzarten) | `now`, `mode: cluster\|single\|combined\|atmosphere`, `grouped` (`false` = Einzelblitze, übersteht jeden Ansichtswechsel), `profile: classic\|early\|balanced\|late`, `radii`, `phase: live\|replay\|simulation`, `effects` (Hauptschalter), `atmosphere`, `atmosphereStrength`, `dynamicActivity`, `events`, `eventStrength`, `groundUnknown`, `groundLight` (Schein am Boden und auf Wasser), `damped` (nur gedämpftes Wolkenlicht), `effectLoop`, `pins` (angehobene Cluster in 3D) |
| `points` | GeoJSON-Punkte: `condition` (`black_ice`, `ice`, `freezing_rain`, `snow`, `frost`, `fog`, `dry`, `station`, `rain`, `thunderstorm`, `marker`), `semantics`, `text` (Messwerte unter dem Emblem, ab Zoom 6,8) | |
| `motion` | `[{from,bearingDeg,speedKmh,minutes,spreadDeg}]` | |
| `wind-arrows` | GeoJSON-Punkte: `fromDeg`, `speedKmh` | |
| `wind-flow` | `{west,south,east,north,width,height,u,v}` m/s | `count`, `color` |
| `clouds` | `{areas:[{id,center,radiusKm,density,style?,form?,bearingDeg?}], precipitation?}` stilisiert | `style: cumulus\|broken\|storm\|showers\|front\|nimbostratus\|stratus\|stratocumulus\|altocumulus\|veil`, `quality: auto\|eco\|low\|medium\|high\|ultra`, `motion: static\|calm\|lively`, `motionTime` (Sekunden), `curtains`, `lighting`, `sun`, `presence` 0–1 (Mindestdeckung in der Draufsicht), `nightLight` 0–1 (Wolken bei Nacht aufhellen, Vorgabe 0) |
| `synoptic` | Frame, siehe unten | `step` (hPa, Vorgabe 4), `isobars`, `centers`, `derive: {radiusDeg, prominence}`, `fronts`, `wind: barbs\|arrows\|false`, `temperature`, `letters: de\|int` |
| `track` | `[{id,name?,observed:[{time,lngLat,label?}],forecast?,runTime?,uncertainty?}]` | `now`, `showForecast`, `maxGapMinutes`, `timeZone` |

## Bewegung der Wolken
`motion: 'calm'` ist seit 0.8 die Vorgabe; `'static'` schaltet ab (`animate: true/false` gilt weiter als calm/static). Die Bewegung verformt nur die Darstellung. Ort, Fläche, Werte und Auswahl bleiben gleich, und sie sagt nichts über Wetterentwicklung oder Wind aus.
- **Live** läuft eine eigene Uhr, die bei verborgener Karte, „Bewegung reduzieren“ oder ausgeschalteter Ebene steht und nichts nachholt.
- **Wiedergabe:** `motionTime: motionTimeAt(zeit)` setzen. Gleiche Zeit ergibt dasselbe Bild; ohne Zeitschritt steht die Wolke still.
- Bewegung nutzt höchstens ein Viertel der Rechenzeit. Wären weniger als etwa zwei Schritte je Sekunde möglich, ruht die Wolke (`getDiagnostics().layers.<id>.resting`).

## Blitzarten
Der Typ kommt nur aus dem Feld `strikeType`. PME leitet ihn nie aus Ort, Polarität, Radar oder Wolke ab.

| Geliefert | Darstellung |
|---|---|
| `ic`, Ort in einer Wolke (oder `cloudId`) | Kanal im Wolkenvolumen, teils verdeckt, nie bis zum Boden |
| `cc` mit `cloudIds: [von, nach]` oder `to: [lon, lat]` in einer zweiten Wolke | Verbindung in der Luft, beide Wolken leuchten |
| `cg` | Kanal bis genau zum gelieferten Ort (oder `ground: [lon, lat]`) |
| `cc` ohne zweite Wolke, `cg` mit `ground: false`, kein Typ | nur diffuses Leuchten in der Wolke am Ort |
| kein Typ (Vorgabe; `groundUnknown: false` zeigt nur diffuses Leuchten) | Erdblitz bis genau zum gelieferten Ort als **Illustration**; der Typ bleibt „nicht geliefert“. Bei `ground: false` weiter nur Leuchten |
| ohne gelieferte Wolke am Ort (außer `cg`) | nur das Kartenzeichen |

Form, Höhe und Licht des Kanals sind Gestaltung. In der Legende steht deshalb „Wolkeneffekte illustrativ“; Anwendungen sollen das übernehmen.

## Atmosphärische Blitze
Zweiter, unabhängiger Mechanismus: Lichtimpulse in und zwischen gelieferten Gewitterwolken, ohne Bezug zu einzelnen Ereignissen. **Illustration, keine Messung.** Sie erzeugen kein Ereignis und berühren Zählung, Cluster, Gefahr, Warnungen, Historie und Einschlagorte nicht. Anwendungen müssen sie sichtbar als Illustration benennen; das Labor zeigt wie.

```js
data: { type: 'FeatureCollection', features: [...], activity: {
  time: Date.now(),              // Pflicht; ohne Zeit keine Animation
  level: 'high',                 // none | low | moderate | high | extreme oder 0…1
  // statt level: strikesPerMinute, strikesPerKm2Minute
  validMinutes: 15,              // danach erlischt die Animation, höchstens 60
  areas: [{ cloudId: 'zelle-1', level: 'extreme' }, { center: [8.1, 53.4], radiusKm: 20, level: 'low' }], // optional: dann blitzen nur diese
} }
```
| Stufe | Wert | mittlerer Abstand | Darstellung |
|---|---|---|---|
| `none` | 0 | – | nichts |
| `low` | 0,25 | rund 12 s | dezentes Aufleuchten |
| `moderate` | 0,5 | rund 7 s | dazu Blitze in der Wolke |
| `high` | 0,75 | rund 3 s | dazu Wolke zu Wolke |
| `extreme` | 1 | rund 1,5 s | häufiger und kräftiger |

- Die Stufe wertet die **Anwendung** aus. PME verteilt gelieferte Raten nur logarithmisch auf die Darstellung (60 Blitze je Minute oder 0,05 je km² und Minute ergeben 1) und bewertet keine Gefahr.
- Ein Gesamtwert gilt für Wolken der Profile `storm`, `showers` und `front`. Ohne Wolke am Ort bleibt es dunkel.
- Höchstens zwei Impulse je Sekunde, dazwischen mindestens 0,45 s Ruhe, unregelmäßige Folge. Stufenwechsel wirken über rund zwölf Sekunden. Auf schwachen Geräten kommen weniger Impulse, nicht weniger Bilder.
- Ereignisse haben Vorrang. Es leuchtet immer nur eine der beiden Quellen, denn beide teilen sich ein Licht.
- Es gelten dieselben Zeitregeln wie für Ereignisse: live nur nahe der Uhrzeit, Rückblick nur in der Wiedergabe. „Bewegung reduzieren“ schaltet beide ab.
- `readActivity(activity, { now })` nennt Stufe und Grund. `getDiagnostics().layers.lightning` liefert `activity` und im Feld `effect` Quelle (`event`, `atmosphere`), `illustrative`, `shown` (Ereignisse) und `atmospheric` (Impulse).

| Schalter | Vorgabe | Wirkung |
|---|---|---|
| `atmosphere` | an | atmosphärische Blitze |
| `atmosphereStrength` | 1 | 0 bis 1,4 |
| `dynamicActivity` | an | folgt der Stufe; aus = gleichbleibend mäßig, solange Aktivität geliefert wird |
| `events` | an | Lichteffekte zu Ereignissen; Marken und Cluster bleiben immer |
| `eventStrength` | 1 | 0 bis 1,4 |
| `groundUnknown` | an | Erdblitz als Illustration bei unbekanntem Typ |

Alle Schalter überstehen Ansichts- und Stilwechsel sowie neue Daten. `lightningOptions(panel.value)` übersetzt den Schalterblock in diese Optionen.

## Lichteffekte
Jeder gelieferte Blitz leuchtet live höchstens einmal (gleiche `id` oder gleicher Ort und gleiche Zeit gelten als dasselbe Ereignis), frühestens alle 2,4 s und nur im Bildausschnitt. Warten mehrere, leuchten bis zu zwei weitere im selben Impuls schwach mit; gezählt werden weiter alle. Nach Pause, verborgenem Tab oder Rücksprung aus der Zeitreise wird nichts nachgeholt. Weicht `now` mehr als zwei Minuten von der Uhrzeit ab, blitzt nichts – außer die Anwendung setzt `phase: 'replay'` und kennzeichnet die Wiedergabe. `effectLoop` wiederholt Blitze und ist nur für Vorführungen gedacht.

## Niederschlagsvorhänge
Brauchen `curtains: true` und dasselbe Raster (mm/h) in `data.precipitation`. Ohne belegten Niederschlag ab 0,5 mm/h entsteht nichts.

**Wolken-Kennung:** `id` je Gebiet bestimmt die Form. Dieselbe `id` über alle Zeitschritte verwenden, sonst wechselt die Gestalt. Ohne `id` zählt die Position in der Liste.

## Licht
Himmel, Dunst, Wolken, Regen, Gelände und Wasser lesen denselben Zustand. `setLighting('auto', sunAt(zeit, [lon, lat]), moonAt(zeit, [lon, lat]), { time, lngLat })` folgt Sonne, Mond und Sternen; `setScene({ celestial: 'auto'|'on'|'off', stars: 'off'|'stars'|'figures', moon: 'real'|'blood', twinkle })` steuert den Himmel; `auto` lässt ihn in „Gefahrenlage“ leer (D-53). `getSky()` liefert `active`, `reason` (`view`, `off`, `covered`, `fallback`) und `basis` je Angabe, `moonImages: { silver, blood }` beim Erzeugen liefert eigene Mondbilder (quadratisch, Scheibe randfüllend, Norden oben; D-50); `getSky()` nennt, was über dem Horizont steht. Sichtbar ab etwa 72 Grad Neigung (D-47); für Rückblick und Prognose die **betrachtete** Zeit übergeben. Ohne Sonnenstand gilt eine gestaltete Stimmung. `getLight().source` sagt, was gilt (`caller` oder `style`).

## Gelände und Wasser
```js
createPremiumMap({ …, dem: { tiles: ['/dem/{z}/{x}/{y}.webp'], encoding: 'terrarium', tileSize: 512, maxzoom: 6, bounds: [3, 44, 17, 57], attribution: 'Quelle' } });
map.setScene({ terrain: true, exaggeration: 1, water: 0.85 });
```
Die Bibliothek enthält keine Höhendaten und ruft keine ab. Ohne `dem` bleibt die flache Karte mit Schummerung (`getCapabilities().terrain === false`). `shadingStrength` (0,3–2, Vorgabe 1) verstärkt die Schummerung, etwa für dunkle Stile. `exaggeration` über 1 bitte sichtbar kennzeichnen. Wasserglanz entsteht nur, wo die Grundkarte Wasser gezeichnet hat; er sagt nichts über Wellen, Wind oder Pegel. In „Gefahrenlage“ ist er zurückgenommen.

**Nebel des Krieges (0.10.5):** `setScene({far})` mit `'clear'` (Vorgabe) oder `'fog'`. Ab 55° Neigung enden Wolken, Wind und Radar an der NDK-Grenze (weicher Übergang ab der 1,8-fachen, Ende bei der 2,4-fachen Entfernung zur Kartenmitte); bei `'clear'` bleibt die Karte bis zum Horizont klar, bei `'fog'` deckt Bodennebel die Ferne zu. Blitze, Warnflächen, Ortsnamen und die Karte bleiben immer. Grenze und Maß: `src/core/far.js`.

## Schalterblock
`createEffectsPanel({ root, value, onChange, only? })` liefert Schalter für Bewegung, atmosphärische Blitze, Ereignisblitze, Vorhänge, Licht, Gelände, Wasser und Qualität. Den Zustand speichert die Anwendung. `setCapabilities(map.getCapabilities())` sperrt Nichtverfügbares mit Grund.

## Radarkacheln
```js
map.addLayer('radar', { type: 'radar-tiles', meta, options: { load, mode: 'soft' }, data: { sources: [       // hinten liegende Quelle zuerst
  { id, template: '/radar/{z}/{x}/{y}.png',                    // oder WMS mit {bbox-epsg-3857}
    bounds: { west, south, east, north }, maxzoom, opacity, attribution, legend: { unit, entries: [{ value, label, color }] },
    noData: { width, height, bounds: [w, s, e, n], bits },     // belegt: hier wurde nicht gemessen (Base64, 1 Bit je Zelle, ab Nordwest)
    exclude: [{ west, south, east, north, unlessNoDataOf: 'andereQuelle' }], plan: { zoom, tiles: [[x, y]] } } ] } });
```
`load(url, { source, z, x, y, signal })` liefert `Blob` oder `ImageBitmap`; PME ruft nichts selbst ab. Fehlgeschlagene Kacheln melden das Ereignis `tiles` und erscheinen schraffiert, sofern keine andere Quelle das Gebiet abdeckt. Quellen werden nie vermischt, Farben nie umgerechnet; „Weich“ setzt nur einen Saum außen an. `sampleRadar(bounds)` liefert aus geladenen Kacheln ein Raster für Regenvorhänge und nimmt dabei die **untere** Klassengrenze.

## Verlaufsbild und Datenstand
`createSeriesChart({ root, title, series: { unit, datum, source, points: [{ time, value, kind: 'observation' | 'forecast' | 'tide', issuedAt }] }, marks: [{ value, label, source }], now, timeZone })` zeichnet Pegel oder Niederschlag. Lücken unterbrechen die Linie, Prognosen ohne Ausgabezeit und Werte ohne Einheit werden nicht gezeichnet, Richtwerte brauchen Namen und Quelle. Werte sind per Zeiger, Pfeiltasten und Tabelle lesbar.

`createStatusList({ root, timeZone, all })` zeigt veraltete, teilweise und fehlende Daten: `set(layers, rejected)`.

## Diagnose
`getDiagnostics()` → `canvas`, `pixelRatio`, `antialias`, `renderer`, `images`, `scene`, `layers` und `frame` (`frames, fps, intervalMs, intervalMsP95, frameMs, frameMsP95`). `fps` gilt nur für aufeinanderfolgende Bilder; eine ruhende Karte zeichnet nicht. Prozessorlast, Auslastung der Grafikeinheit, belegter Grafikspeicher und Temperatur verrät kein Browser.

## Synoptischer Frame
```js
{ product: 'Bodenanalyse', source: 'Quelle', kind: 'analysis' /* oder 'forecast' */, validTime, runTime /* Pflicht bei forecast */, receivedAt,
  crs: 'EPSG:4326', quality: 'ok', attribution, coverage,
  pressure:    { west, south, east, north, width, height, values, unit: 'hPa', level: 'msl' },   // nur auf Meereshöhe reduzierte Felder
  temperature: { …Gitter, unit: '°C' },
  wind:        { …Gitter, u, v, unit: 'm/s' },
  isobars: [{ level, geometry: LineString | MultiLineString }],           // gelieferte Linien haben Vorrang vor eigenen aus dem Druckfeld
  centers: [{ id, type: 'H' | 'L', lngLat, hPa, derived? }],              // ohne Angabe: aus dem Feld abgeleitet und so gekennzeichnet
  fronts:  [{ id, type: 'cold' | 'warm' | 'occluded' | 'stationary', side: 'left' | 'right', coordinates, name }] }
```
`side` ist die Seite in Zeichenrichtung, zu der die Front zieht (stationär: Seite der Dreiecke). Fehlt sie, erscheint eine neutrale gestrichelte Linie. Raster: Zeile 0 = Norden, Werte gelten in der Zellmitte, `null` = keine Daten; `east` darf über 180 hinausgehen.
Abgelehnt werden: Stationsdruck, andere Einheiten, Prognosen ohne Lauf, doppelte Front-IDs, unendliche Werte.

## Zeit
```js
const tm = createTimeMachine({ now, maxFrames: 240 });
tm.addSource('radar', { frames: [{ kind: 'observation', validTime, receivedAt, data }], maxAgeMs: 600000 });
const { frame, status, run } = tm.at('radar', zeit, { mode: 'auto', asOf });   // status: ok | gap | before-start | ended | missing
tm.runs('modell'); tm.selectRun('modell', run); tm.gaps('radar');
const loader = createFrameLoader((key, signal) => holeAusRouter(key, signal)); // Abruf gehört der Anwendung; Verspätetes wird verworfen
```
`createTimeBar({ root, timeline, times, now, timeZone, gaps })`, `createViewBar({ root, onSelect })` und `createSnapshots(…)` sind freiwillige DOM-Bausteine. Sie gehören neben die Karte, nicht darüber.

## Ansichten
`map.applyView('storm3d')` ändert Sichtbarkeit, Neigung und Darstellungsoptionen der vorhandenen Ebenen und liefert `missing` für fehlende Daten. Mittelpunkt, Zoom, Auswahl, Radien und Clusterprofil bleiben. `overrides` (Map Ebene → sichtbar) hat Vorrang. Vorgaben der Ansicht gelten, bis die Anwendung dieselbe Angabe ändert; eine unveränderte Wiederholung mit neuen Daten zählt nicht. Die Wahl „Cluster / Einzelblitze“ (`grouped` oder `mode: 'single'`) bleibt immer erhalten. Vorschläge je Anwendung: [INTEGRATION.md](INTEGRATION.md).

## Rasterwerte abfragen
`map.inspect([lon, lat])` → `[{ layer, state, value, unit, col, row }]`, unabhängig von der Darstellung. Zustände: `uncovered` (keine Messung), `no-echo`, `zero`, `below-threshold`, `precipitation`, `outside`. Keiner davon bedeutet „trocken“.

Bei Radarkacheln: `class` (mit `class: {from, to, label, unit}` aus der gelieferten Legende), `unclassified` (Farbe steht nicht in der Legende), `transparent` (kein Echo **oder** keine Messung), `uncovered`, `loading`, `outside`; dazu `source`.

## Ohne WebGL
`hasWebGL2() ? createPremiumMap(o) : createFallbackMap(o)`. Die Ersatzkarte versteht dieselben Aufrufe, zeigt Niederschlag, Warnungen, Gewässerabschnitte, Cluster, Punkte und Pegel und nennt, was sie nicht darstellt.
