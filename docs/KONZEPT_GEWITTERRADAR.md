# Integrationskonzept GewitterRadar

**Grundlage:** V4.14.46 DEV, Zweig `feature/v4.14-monitored-areas`, Commit `27b3996` (Manifest 0.25.232), nur gelesen am 27.12.2026. Dieser Stand ist **in Entwicklung, kein Final**. Vor Beginn der Arbeit den dann aktuellen Stand neu lesen; Zeilen und Namen unten können sich ändern. In GewitterRadar wurde nichts verändert.

**Umsetzung (28.12.2026):** GewitterRadar 4.14.47 DEV bringt die Kartenengine-Wahl mit. Abweichend vom Konzept bleibt Leaflet als unsichtbares, führendes Kartenmodell bestehen; dadurch braucht kein Modul eine neue Kartenschnittstelle. Prüfung: `tests/ha/gr.py`.

## Was heute da ist
| Thema | Fundstelle (`frontend/modules/…`) |
|---|---|
| Karte: Leaflet 1.9.4 von unpkg, OpenStreetMap-Kacheln | `core/base-context.js`, `location/radii-map.js` (`_initMap`) |
| Standort, drei Radien, Aura | `radii-map.js` (`_home`, `_syncReferenceMap`, `_syncRadiusAuraSvg`) |
| Blitze aus `geo_location.lightning_strike*` | `map/strikes-warnings.js` (`_ingestStrikes`) |
| Cluster und Einzelblitze | `map/clusters-recent.js` (`_renderMapMarkers`, `_focusCluster`) |
| Wetterebenen direkt auf der Leaflet-Karte | `weather/precipitation-layer.js`, `wind-display.js`, `temperature-display.js`, `synoptic-display.js` |
| WeatherRouter-Client mit Erkennung „nicht installiert“ | `weather/consumer-client.js` |
| Einstellungen | `core/settings-vault.js` |
| Überwachte Orte, eigene Datenbank | `monitored-areas/`, `monitored_areas/` (neu in 4.14) |

Die Clusterregeln sind zwischen 4.13 und 4.14.46 unverändert. Die PME-Paritätsprüfung läuft gegen genau diesen Commit.

## Anbindung
1. **Rendererwahl** als neue Einstellung im Settings Vault: „Bisherige Karte“ (Vorgabe) oder „Premiumkarte“. Kein automatischer Wechsel.
2. **Weiche** in `_initMap`: Vorlage `pme-guard.js`. `own` ist der heutige Leaflet-Aufbau, unverändert.
3. **Handshake:** `consumer.id: 'gewitterradar'`, `version`: Produktversion (`4.14.46`), `instance.id`: vorhandene Kartenkennung. Pflicht: `core.map`, `lightning.clusters`, `data.gewitterradar`.
4. **Daten:** `this._strikes` mit `id, lat, lon, firstSeen, distance` passt ohne Umbau zu `adapters.fromGewitterRadar`. Erfassung, Verlauf, Gefahrenbewertung, Warnton und Warnanzeige bleiben vollständig in GewitterRadar und laufen auch ohne Karte.
5. **Bedienung:** Cluster-Browser an `getClusters`, `stepCluster`, `focusCluster` und das Ereignis `cluster-select`; Radiusfilter an `setRadii` und `setObservationRadius`.
6. **Diagnose:** Rückfallgrund im vorhandenen Diagnosecockpit zeigen; Befunde des WeatherRouter über `setWeatherState` melden.

## Datenverträge und Grafiken
`pme.layers` 1, `weather_router.consumer` 1 (Vorhersagebilder später 2). Originalgrafiken, Kompass, Medaillon, Eye Hub und Mondbilder bleiben in GewitterRadar und liegen als HTML über der Karte. Mondbilder kann die Anwendung als `moonImages` übergeben.

## Profile
| Einsatz | Profil | Anwendungsversion |
|---|---|---|
| Pilot | `GR-DEV` | ab 4.13, auch 5.0-Entwicklungsstände |
| später nach Abnahme | `GR-STABLE` | ab 4.13 bis vor 5.0 |

Für die geplante Mehr-Engine-Fassung 5.0 kommt eine neue Profilrevision; STABLE nimmt sie nicht ungeprüft an.

## Lücken vor dem Pilotbetrieb
- **Überwachte Orte:** PME kennt einen Referenzort mit drei Radien. Mehrere Orte mit eigenen Radien brauchen eine Erweiterung (Ringe je Ort) oder erscheinen zunächst nur als Punkte.
- **Straßenkarte:** Die Offline-Grundkarte hat keine Straßen. Für den Alltag `base: 'openfreemap'` nötig, also ein externer Kachelabruf wie heute bei OpenStreetMap.
- **Wetterebenen:** Sie hängen fest an Leaflet. Im Pilot nur Karte, Radien, Blitze und Cluster; danach Radar über `radar-tiles`, zuletzt Wind, Temperatur und Synoptik. Bis dahin meldet die Premiumkarte diese Ebenen als nicht verfügbar.
- **Zoomzählung:** Leaflet zählt um eins höher als MapLibre (`clusterZoom` rechnet um).
- **Direkte Zugriffe auf `this._map`** gibt es in gut einem Dutzend Dateien. Vor dem Pilot eine schmale Kartenschnittstelle einziehen.

## Rückfall
PME fehlt, passt nicht oder scheitert: Leaflet startet wie heute, der Grund ist sichtbar, die Einstellung bleibt auf „Premiumkarte“. „Erneut versuchen“ genügt. Blitzortung, Wetterdaten und Warnungen hängen nicht an der PME.

## Verifikation
Clusterparität gegen den Zielcommit; gleiche Zählung in beiden Renderern über eine Stunde Betrieb; Gefahrenwarnung bei abgeschalteter PME; Umschalten hin und zurück ohne Neuladen; Integration während offener Karte neu laden; Android, iPhone und iPad mit Messwerten.

## Reihenfolge
1. Kartenschnittstelle in GewitterRadar · 2. Weiche und Rückfall, ohne sichtbare Änderung · 3. Karte, Radien, Blitze, Cluster mit `GR-DEV` auf VM109 · 4. Radar · 5. weitere Ebenen, überwachte Orte. Jeder Schritt mit eigenem Auftrag.
