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
Zusätzlich nötig: `vendor/maplibre/maplibre-gl.css` und `src/pme.css`.

## Methoden
`setCamera` `getCamera` `getBounds` `fitBounds` `fitRadius` `recenter` `setViewMode(flat|tilt|perspective|atmosphere|horizon)` · `setReference` `setObservationRadius` `setRadii({observation, storm, danger, aura})` · `setLighting(day|golden|dusk|night|storm|overcast, {altitudeDeg, azimuthDeg}?)` · `addLayer` `updateLayer` `setLayerVisible` `setLayerOpacity` `moveLayer` `removeLayer` `hasLayer` `listLayers` · `setTheme(id, base?)` · `applyView(id, {camera, overrides})` `getCapabilities()` `inspect(lngLat)` `snapshot({width, height})` · `getDiagnostics` `resize` `destroy`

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
| `warnings` | GeoJSON-Flächen: `level 1–4`, `phenomenon`, `onset`, `expires`, `headline`, `description`, `instruction` | `now`, `showExpired` (Historie), `patterns: selected\|always` |
| `water-sections` | GeoJSON-Linien: `basis: official_warning\|official_section`, `status: confirmed\|forecast`, `water: river\|coast` | |
| `gauges` | GeoJSON-Punkte: `level`, `unit`, `datum`, `trend`, `time`, `forecast`, `forecastAt`, `classification`, `sourceHealth` | `stale` |
| `lightning` | GeoJSON-Punkte: `id`, `time` (ISO oder ms), `distance` (km), `danger` (von der Anwendung) | `now`, `mode: cluster\|single\|combined\|atmosphere`, `profile: classic\|early\|balanced\|late`, `radii`, `phase: live\|replay\|simulation`, `effects`, `effectLoop`, `pins` (angehobene Cluster in 3D) |
| `points` | GeoJSON-Punkte: `condition`, `semantics` | |
| `motion` | `[{from,bearingDeg,speedKmh,minutes,spreadDeg}]` | |
| `wind-arrows` | GeoJSON-Punkte: `fromDeg`, `speedKmh` | |
| `wind-flow` | `{west,south,east,north,width,height,u,v}` m/s | `count`, `color` |
| `clouds` | `{areas:[{id,center,radiusKm,density,style?,bearingDeg?}], precipitation?}` stilisiert | `style: cumulus\|broken\|storm\|showers\|front\|nimbostratus\|stratus\|stratocumulus\|altocumulus\|veil`, `quality: auto\|eco\|low\|medium\|high\|ultra`, `animate`, `curtains`, `lighting`, `sun`, `presence` 0–1 (Mindestdeckung in der Draufsicht) |
| `synoptic` | Frame, siehe unten | `step` (hPa, Vorgabe 4), `isobars`, `centers`, `derive: {radiusDeg, prominence}`, `fronts`, `wind: barbs\|arrows\|false`, `temperature`, `letters: de\|int` |
| `track` | `[{id,name?,observed:[{time,lngLat,label?}],forecast?,runTime?,uncertainty?}]` | `now`, `showForecast`, `maxGapMinutes`, `timeZone` |

## Lichteffekte
Jeder gelieferte Blitz leuchtet live höchstens einmal, frühestens alle 2,4 s und nur im Bildausschnitt. Weicht `now` mehr als zwei Minuten von der Uhrzeit ab, blitzt nichts – außer die Anwendung setzt `phase: 'replay'` und kennzeichnet die Wiedergabe. `effectLoop` wiederholt Blitze und ist nur für Vorführungen gedacht.

## Niederschlagsvorhänge
Brauchen `curtains: true` und dasselbe Raster (mm/h) in `data.precipitation`. Ohne belegten Niederschlag ab 0,5 mm/h entsteht nichts.

**Wolken-Kennung:** `id` je Gebiet bestimmt die Form. Dieselbe `id` über alle Zeitschritte verwenden, sonst wechselt die Gestalt. Ohne `id` zählt die Position in der Liste.

## Synoptischer Frame
```js
{ product: 'Bodenanalyse', source: 'Quelle', kind: 'analysis' /* oder 'forecast' */, validTime, runTime /* Pflicht bei forecast */, receivedAt,
  crs: 'EPSG:4326', quality: 'ok', attribution, coverage,
  pressure:    { west, south, east, north, width, height, values, unit: 'hPa', level: 'msl' },   // nur auf Meereshöhe reduzierte Felder
  temperature: { …Gitter, unit: '°C' },
  wind:        { …Gitter, u, v, unit: 'm/s' },
  centers: [{ id, type: 'H' | 'L', lngLat, hPa }],                       // ohne Angabe: aus dem Feld abgeleitet und so gekennzeichnet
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
`map.applyView('storm3d')` ändert Sichtbarkeit, Neigung und Darstellungsoptionen der vorhandenen Ebenen und liefert `missing` für fehlende Daten. Mittelpunkt, Zoom, Auswahl, Radien und Clusterprofil bleiben. `overrides` (Map Ebene → sichtbar) hat Vorrang. `CONSUMER_PROFILES` enthält Vorschläge für GewitterRadar und WSP (kompakt, aufgeklappt, PRO).

## Rasterwerte abfragen
`map.inspect([lon, lat])` → `[{ layer, state, value, unit, col, row }]`, unabhängig von der Darstellung. Zustände: `uncovered` (keine Messung), `no-echo`, `zero`, `below-threshold`, `precipitation`, `outside`. Keiner davon bedeutet „trocken“.

## Ohne WebGL
`hasWebGL2() ? createPremiumMap(o) : createFallbackMap(o)`. Die Ersatzkarte versteht dieselben Aufrufe, zeigt Niederschlag, Warnungen, Gewässerabschnitte, Cluster, Punkte und Pegel und nennt, was sie nicht darstellt.
