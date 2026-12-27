# Adapter

Adapter übersetzen Daten einer Anwendung in PME-Ebenen. **Der WeatherRouter beschafft, die Anwendung bewertet, PME zeichnet.** Adapter rufen nichts ab, wählen keinen Anbieter und leiten keine Gefahr ab.

Rückgabe immer: `{ reference?, radii?, layers: [{ id, type, data, meta, options }], rejected: [{ what, reason }] }`. `rejected` nennt jeden nicht darstellbaren Eintrag; die Anwendung zeigt ihn an, zum Beispiel mit `createStatusList`.

```js
const r = adapters.fromWeatherStation({ station, radiusKm, load, answers: { mosaic, warnings, stations, gauges, motion, wind, temperature, synoptic: [isobaren, zentren, fronten] }, lightning, sections });
adapters.applyAdapted(map, r);                 // legt an, aktualisiert und entfernt, was in dieser Übergabe fehlt
statusListe.set(r.layers, r.rejected);
```
`applyAdapted(map, ergebnis, gruppe)`: Wer Radar und Warnungen getrennt übergibt, nennt je Weg eine eigene Gruppe. Sonst entfernt die zweite Übergabe die Ebenen der ersten.

## Antworten des WeatherRouter
Grundlage ist der veröffentlichte WeatherRouter **1.0.7** ([weather-router-pub](https://github.com/TheDaimos/weather-router-pub)), nur gelesen.

| Adapter | Antwort | Ebene | Regeln |
|---|---|---|---|
| `radarFromRouter(a, {load, mode})` | `resolve_mosaic`, Vertrag 2 | `radar-tiles` | Reihenfolge, Ausschlüsse, Kachelplan und Messmaske werden ausgeführt, nicht ersetzt |
| `warningsFromRouter(a, {history})` | `warning_center`, Vertrag 1 | `warnings` | ohne amtliche Fläche oder Stufe keine Warnfläche |
| `lightningFromRouter(a, {home, radii})` | Ereignisliste `weather.lightning.observed.events` | `lightning` | „cloud“ und „ground_or_unspecified“ sind **kein** Blitztyp; bei „cloud“ entsteht auch mit `groundUnknown` nie ein Erdblitz (`ground: false`) |
| `windFromRouter` | `resolve_wind_field` | `wind-flow` | Süd-Nord-Raster wird gedreht, fehlende Knoten bleiben leer |
| `temperatureFromRouter` | `resolve_temperature_field` | `synoptic` | nur Einheit K, umgerechnet in °C |
| `synopticFromRouter` | `resolve_synoptic` (Isobaren, Zentren **oder** Fronten) | `synoptic` | je Antwort eine Ebene mit eigenem Lauf; Zugseite nur bei `symbol_side_authorized` |
| `gaugesFromRouter` | `gauges`, Vertrag 1 | `gauges` | gestörter Wert entfällt; `state_mnw_mhw` ist keine Warnung |
| `stationsFromRouter` | `station_ring`, Vertrag 1 | `points` mit Werten | Station ohne Wert wird genannt |
| `motionFromRouter(a, {home})` | `precipitation_motion`, Vertrag 1 | `motion` | Pfeil endet am Standort; nur bei `status: ok` |
| `seriesFromRouter` | `precipitation_nowcast`, `station_series`, Datensätze `weather_router.hydrology.v1` | Reihe für `createSeriesChart` | gemischte Messstellen, Einheiten oder Bezugshöhen werden abgelehnt |

Gemeinsam gilt: Ist eine Antwort nicht verfügbar, entsteht keine Ebene, und `rejected` nennt den Grund des Routers im Original (`provider_disabled`, `cap_snapshot_stale`, …). Die Anwendung übersetzt ihn für ihre Nutzer. Abgelaufene Gültigkeit wird `stale`, teilweise verfügbare Daten werden `partial`.

### Radar aus zwei Quellen
- Der DWD hat Vorrang. OPERA erscheint außerhalb des DWD-Gebiets und dort, wo die mitgelieferte Maske belegt, dass der DWD nicht gemessen hat, oder wo die DWD-Kachel nicht geladen werden konnte.
- Die Regel stimmt Bildpunkt für Bildpunkt mit GewitterRadar überein: 24 Kacheln, 1.572.864 Bildpunkte, 0 Abweichungen (`node tests/contract/ausschluss.mjs <GewitterRadar>`). Bewusster Unterschied: Liefert der Router **keine** Maske, hält PME das Ausschlussgebiet ein; GewitterRadar zeichnet OPERA dann unter den DWD.
- `load(url, { source, z, x, y, signal })` gehört der Anwendung. Anmeldung gehört in den Kopf der Anfrage; Adressen mit Schlüsseln lehnt PME ab.
- Farben bleiben Anbieterfarben. `inspect` nennt Quelle und Klasse aus der gelieferten Legende, nie einen genaueren Wert. Durchsichtig heißt „kein Echo oder keine Messung“, nicht „trocken“.

### Verlauf
Der Mosaikvertrag kennt neben `latest_coherent` auch `time: { mode: 'at_time', target_time }`. Welche Zeiten ein Anbieter dafür noch vorhält, entscheidet der Router; das ist hier nicht erprobt. Die Anwendung fragt die gewünschten Zeiten ab oder bewahrt Antworten auf und übergibt sie mit Empfangszeit an `createTimeMachine`. Lücken und eine Zukunft ohne Prognose bleiben leer (Szenario Y02).

### Pegel an Weser, Hunte und Elbe
Karte und Ganglinie sind vorbereitet. Der Router speichert diese Datensätze intern; einen Abruf für Anwendungen haben wir in 1.0.7 nicht gefunden. Für die spätere Gewässer-Anwendung fehlt außerdem die amtliche Zuordnung von Warngebieten zu Uferlinien. Bis dahin zeigt PME die Messstelle, keine gefärbte Strecke.

## GewitterRadar
`fromGewitterRadar({ home, radii, aura, profile, mode, grouped, now, replay, quality, source, activity, strikes: [{ id, lat, lon, firstSeen, distance?, danger?, strikeType?, cloudId?, cloudIds?, to?, ground? }] })` → Ebene `lightning`. `grouped` ist der Schalter „Gruppiert / Einzelblitze“ und bleibt über Ansichtswechsel erhalten; gruppiert lösen sich Cluster je nach `profile` beim Hineinzoomen auf. Gefahr entscheidet die Anwendung. `strikeType` nur weitergeben, wenn die Quelle ihn ausdrücklich nennt; die Ereignisse von Blitzortung enthalten keinen.

### Gewitteraktivität
`activity` wird unverändert an die Ebene durchgereicht ([Form](API.md#atmosphärische-blitze)). Die Auswertung bleibt in der Anwendung, zum Beispiel aus ihrer eigenen Blitzfrequenz:
```js
const recent = strikes.filter((s) => now - s.firstSeen <= 10 * 60000).length;
fromGewitterRadar({ …, strikes, activity: { time: now, strikesPerMinute: recent / 10 } });
```
Fehlt `activity`, gibt es keine atmosphärischen Blitze. PME zählt dafür nie selbst.

### Ereignisse aus Home Assistant
`strikesFromHomeAssistant(hass.states)` liest `geo_location.lightning_strike*` (Blitzortung und gleich gebaute Quellen) und liefert `{ strikes, rejected }` für `fromGewitterRadar`. Die Anwendung übergibt die Zustände, PME ruft nichts ab. Sensoren mit Entfernung und Richtung, aber ohne Ort, ergeben kein Ereignis: PME rechnet daraus keinen Einschlagort.

| Quelle | Weg | Blitztyp |
|---|---|---|
| Blitzortung über Home Assistant | `strikesFromHomeAssistant` → `fromGewitterRadar` | nicht geliefert |
| GewitterRadar | `fromGewitterRadar` | nur, wenn die Anwendung ihn hat |
| WeatherRouter | `lightningFromRouter` | nicht geliefert; „cloud“ schließt den Boden aus |
| künftige Quellen | `fromGewitterRadar` mit `{ id, lat, lon, firstSeen }` | `strikeType` nur bei ausdrücklicher Angabe |

## Weitere
`synopticToLayer(frame)`, `gaugesToLayer(liste)`, `stationsToPoints(liste)`, `layerSpec(type, data, meta, options)` für eigene Daten in den Formen der [API](API.md). `asSimulation(ergebnis)` kennzeichnet Testdaten; dasselbe bewirkt `simulated: true` in `fromWeatherStation`.

## Umstieg von 0.8
| Entfallen in 0.9 | Stattdessen |
|---|---|
| `fromWeatherRouter({fields})` (erfundene neutrale Form) | die `…FromRouter`-Adapter für die echten Antworten |
| `fromWeatherStationPro` | `fromWeatherStation` mit `answers`; eigene Ebenen über `layers` |
| `fromWeatherStation({radar, warnings, stations, gauges})` | `answers` oder `layers: [{ id, …layerSpec(…) }]` |
| `pegelonlineToGauges` | `gaugesFromRouter`; PME verarbeitet keine Anbieterantworten mehr |
| `mmPer10MinToRate`, `CONSUMER_PROFILES`, `frameAt` | Umrechnung in der Anwendung; Vorschläge in [INTEGRATION.md](INTEGRATION.md); `createTimeMachine().at()` |

## Was geprüft ist
`tests/contract/router.py` lässt die Funktionen des WeatherRouter 1.0.7 erfundene Eingaben verarbeiten und legt die Antworten in `fixtures/router/antworten.json` ab. Mosaikplan, Maske, CAP-Warnung, Pegel, Zugrichtung, Temperatur-Frame und Hydrologie rechnet oder prüft dabei der Router selbst. Wind, Stationsliste, Nowcast und Blitzliste sind nach seinen Rückgabezeilen nachgebaut. **Keine einzige echte Messung und keine laufende Installation war beteiligt.**
