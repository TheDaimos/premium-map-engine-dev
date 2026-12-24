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
`setCamera` `getCamera` `getBounds` `fitBounds` `fitRadius` `recenter` `setViewMode(flat|tilt|perspective|atmosphere)` · `setReference` `setObservationRadius` · `addLayer` `updateLayer` `setLayerVisible` `setLayerOpacity` `moveLayer` `removeLayer` `hasLayer` `listLayers` · `setTheme(id, base?)` · `resize` `destroy`

## Ereignisse (`map.on`)
`ready`, `layers`, `theme`, `camera`, `select` (`{lngLat, hits[]}`, alle überlappenden Objekte), `error`.

## Meta je Layer
`title`, `source`, `semantics` (`official_warning|observation|forecast|stylized|simulation`), `quality` (`ok|stale|partial|missing`), `validAt`, `issuedAt`, `coverage`, `legend`. Ohne Angabe gilt `simulation`.

## Layertypen und Daten
| Typ | Daten | Optionen |
|---|---|---|
| `precipitation` | `{west,south,east,north,width,height,values,unit:'mm/h'}`; `null` = keine Abdeckung | `mode: soft\|precise\|smooth` (`smooth` = interpolierte Darstellung), `radius`, `scale` |
| `warnings` | GeoJSON-Flächen: `level 1–4`, `phenomenon`, `onset`, `expires`, `headline` | `now`, `showExpired` |
| `water-sections` | GeoJSON-Linien: `basis: official_warning\|official_section`, `status: confirmed\|forecast`, `water: river\|coast` | |
| `gauges` | GeoJSON-Punkte: `level`, `unit`, `datum`, `trend` | |
| `lightning` | GeoJSON-Punkte: `time`, `danger` (von der Anwendung) | `now`, `grouped`, `effects` (3D-Blitz, Standard an) |
| `points` | GeoJSON-Punkte: `condition`, `semantics` | |
| `motion` | `[{from,bearingDeg,speedKmh,minutes,spreadDeg}]` | |
| `wind-arrows` | GeoJSON-Punkte: `fromDeg`, `speedKmh` | |
| `wind-flow` | `{west,south,east,north,width,height,u,v}` m/s | `count`, `color` |
| `clouds` | `{areas:[{center,radiusKm,density}]}` stilisiert | `style: cumulus\|veil\|storm`, `quality`, `animate` |
