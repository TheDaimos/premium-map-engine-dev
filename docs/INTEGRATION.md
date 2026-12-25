# Spätere Einbindung (eigener, freizugebender Auftrag)

## Gemeinsam
Festes Paket (`scripts/build.py`) mit Version + SHA-256 in die Anwendung kopieren. Keine automatische Aktualisierung, kein CDN. MapLibre 6.6.0 ist dieselbe Version wie in WSP.

**Neu in 0.8, alles abschaltbar:** `createEffectsPanel` (Bewegung, Blitzeffekte, Vorhänge, Licht, Gelände, Wasser, Qualität), Höhenquelle über `dem` (ohne Quelle bleibt die Karte flach). Produktiv braucht die Anwendung eigene Höhenkacheln mit geklärter Lizenz; die mitgelieferten sind auf Europa und rund 900 m begrenzt.

## Weather Station Premium
1. PME-Karte nur im PRO-Modus hinter einer Einstellung; `dwd-map.js` bleibt Vorgabe und Rückfall.
2. Zuerst Grundkarte, Ringe, Standortmarker; dann Warnflächen (Anbindung ans Warnungscenter über `select`); danach Radar.
3. Vorher nötig: Kacheltyp für DWD/OPERA-WMS (siehe ADAPTER.md), Shadow-DOM-Prüfung (CSS in den Shadow Root), Premium-Marker-Grafik.
4. Fachansicht „Gewässer & Küsten“: `water-sections` + `gauges`.

## GewitterRadar
1. Nie automatisch umstellen; PME als wählbarer Renderer neben Leaflet.
2. Vorhanden: Cluster mit nachgewiesener Parität ([CLUSTER_PARITAET.md](CLUSTER_PARITAET.md)), vier Auflösungsprofile, drei Radien mit Innenaura, Einzelblitz-Ansicht, Wiedergabe, Cluster-Navigation über die API.
3. Bleibt in GewitterRadar: Blitzortung-Anbindung, Historie, Gefahrenbewertung, Einstellungen, Cluster-Browser samt Infinity-Modus, Eye Control, Kompass, Trend-Medaillon.
4. Ablauf: `fromGewitterRadar(...)` → `applyAdapted(map, …)`; bei jeder neuen Datenlage erneut. Cluster-Browser an `getClusters`, `stepCluster`, `focusCluster` und das Ereignis `cluster-select` anschließen.
5. Vor der Einbindung prüfen: Shadow DOM, echte Geräte, CSP (Worker für das Wolkenrauschen; ohne Worker rechnet der Hauptthread).
