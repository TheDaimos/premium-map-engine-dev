# Spätere Einbindung (eigener, freizugebender Auftrag)

## Gemeinsam
Festes Paket (`scripts/build.py`) mit Version + SHA-256 in die Anwendung kopieren. Keine automatische Aktualisierung, kein CDN. MapLibre 6.6.0 ist dieselbe Version wie in WSP.

## Weather Station Premium
1. PME-Karte nur im PRO-Modus hinter einer Einstellung; `dwd-map.js` bleibt Vorgabe und Rückfall.
2. Zuerst Grundkarte, Ringe, Standortmarker; dann Warnflächen (Anbindung ans Warnungscenter über `select`); danach Radar.
3. Vorher nötig: Kacheltyp für DWD/OPERA-WMS (siehe ADAPTER.md), Shadow-DOM-Prüfung (CSS in den Shadow Root), Premium-Marker-Grafik.
4. Fachansicht „Gewässer & Küsten“: `water-sections` + `gauges`.

## GewitterRadar
1. Nie automatisch umstellen; PME als wählbarer Renderer neben Leaflet.
2. `lightning` deckt Alter, Gefahr und Cluster ab. **Fehlt noch:** Eye-Hub, Kompass, Innenaura in Bändern, Kompass-Zielzustände, zweistufiges Blitzziel, Radienfilter, stabile inkrementelle Updates für große Blitzmengen.
3. Drei Radien (Beobachtung/Gewitter/Gefahr) fehlen noch; heute gibt es einen.
