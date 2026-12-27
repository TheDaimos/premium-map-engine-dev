# Einbau in eine Anwendung (eigener, freizugebender Auftrag)

**Seit 0.10** geschieht der Einbau über die zentrale Integration und den Browser-Client: [PLATTFORM.md](PLATTFORM.md), Vorlage [`platform/examples/pme-guard.js`](../platform/examples/pme-guard.js). Konzepte: [GewitterRadar](KONZEPT_GEWITTERRADAR.md), [Weather Station Premium](KONZEPT_WEATHERSTATION.md). Der direkte Weg unten bleibt für öffentliche Seiten und Anwendungen ohne Home Assistant gültig.

In 0.9 wurde nichts in GewitterRadar, Weather Station oder WeatherRouter eingebaut. Vorbild für den Einbau ist die Probekarte [`lab/einbettung.js`](../lab/einbettung.js).

## Paket
`python3 scripts/build.py` erzeugt das Paket mit Prüfsumme. Fest in die Anwendung kopieren; keine automatische Aktualisierung, kein CDN. MapLibre 6.6.0 liegt bei und ist dieselbe Version wie in Weather Station Premium. Alle Dateien vom selben Server ausliefern.

## Ablauf
1. `ensureStyles(shadowRoot, [maplibre-gl.css, pme.css])` abwarten. Stile der Seite wirken im Shadow DOM nicht.
2. `hasWebGL2()` prüfen; ohne WebGL2 `createFallbackMap`.
3. `createPremiumMap({ maplibre, container, … })`, auf `ready` warten.
4. Router-Antworten durch `adapters.fromWeatherStation(…)`, dann `applyAdapted` und `createStatusList`.
5. Bei neuen Daten Schritt 4 wiederholen, nicht die Karte neu bauen.
6. Beim Entfernen `destroy()`.

## Geprüft mit der Probekarte (`tests/browser/embed.py`, Chromium)
| Thema | Ergebnis |
|---|---|
| Shadow DOM | zwei Ebenen verschachtelt; Stile, Bedienung und Antippen funktionieren, Auswahl kommt als Ereignis heraus |
| Inhaltsrichtlinie | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self'` ohne Verstoß |
| Worker | drei Dateien (MapLibre, Rauschen, Wolkenkörper), kein Blob. Sind Worker verboten, wird MapLibre nie fertig **und meldet nichts**: Frist setzen (Probe: 15 s), dann `createFallbackMap` |
| Anmeldung | Radarkacheln über `load` mit Kopfzeile `Authorization`; kein Schlüssel in der Adresse |
| Mehrere Karten | drei zugleich, unabhängig voneinander. Browser begrenzen Grafikkontexte (häufig 16, mobil weniger): Karten außerhalb des Bilds abbauen |
| Lebenszyklus | Umhängen im Dashboard erhält die Karte (Abbau erst nach 400 ms), Verstecken hält das Zeichnen an, Entfernen gibt den Grafikkontext frei, auch mitten im Aufbau |
| Handy | 390×844 bei 3-facher Dichte ohne Überlauf. **Kein echtes Gerät** |

## Einstellungen je Anwendung (Vorschlag)
| | GewitterRadar | WSP kompakt | WSP aufgeklappt | WSP PRO |
|---|---|---|---|---|
| Startansicht | `classic` | `radar` | `hazard` | `storm3d` |
| Ansichten | alle sechs | keine Leiste | Radar, Gefahr, Synoptik, Zeit | ohne Classic |
| Bedienbar | ja | nein (`interactive: false`) | ja | ja |
| Wolken | `auto`, `calm` | `eco`, `static` | `auto`, `calm` | `auto`, `calm` |
| Gelände / Wasser | aus / 0,85 | aus / 0 | aus / 0,85 | an / 0,85 |

Sehr hohe Pixeldichte: `pixelRatio: 2` begrenzt die Zeichenfläche. `antialias: 'auto'` schaltet die Kantenglättung ab doppelter Dichte ab.

## GewitterRadar
1. Nie automatisch umstellen; PME als wählbarer Renderer neben dem bisherigen.
2. Vorhanden: Cluster mit nachgewiesener Parität ([CLUSTER_PARITAET.md](CLUSTER_PARITAET.md)), DWD/OPERA-Vorrang wie im Original, vier Auflösungsprofile, drei Radien mit Innenaura, Einzelblitze, Wiedergabe.
3. Bleibt in GewitterRadar: Blitzortung, Historie, Gefahrenbewertung, Einstellungen, Cluster-Browser, Eye Control, Kompass, Trend-Medaillon.
4. Cluster-Browser an `getClusters`, `stepCluster`, `focusCluster` und `cluster-select` anschließen.

## Weather Station
1. PME hinter einer Einstellung; die bisherige Karte bleibt Vorgabe und Rückfall.
2. Reihenfolge: Grundkarte und Ringe, Warnflächen (Anbindung über `select`), Radar, danach Pegel und Felder.
3. Höhen für 3D-Gelände: [HOEHENQUELLEN.md](HOEHENQUELLEN.md).

## Vorher auf echten Geräten klären
Bildrate, Wärme und Akku; iPhone und iPad (Safari, Companion-App); Kontextverlust nach langem Hintergrund; Wischen auf der Karte innerhalb einer scrollenden Seite. Die Gerätediagnose im Labor erzeugt dafür einen Bericht ohne Standort.
