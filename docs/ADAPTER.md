# Adapter

Adapter wandeln Daten einer Anwendung in PME-Ebenen. Sie holen nichts ab und bewerten nichts. Rückgabe: `{ reference?, radii?, layers, rejected }`; `rejected` nennt jeden nicht darstellbaren Eintrag mit Grund. `applyAdapted(map, ergebnis)` legt Ebenen an oder aktualisiert sie.

| Adapter | Eingang (Kurzform) | Ergebnis | Geprüft |
|---|---|---|---|
| `fromGewitterRadar` | `home`, `radii`, `profile`, `grouped`, `now`, `replay`, `strikes[{id,lat,lon,firstSeen,distance?,danger?}]` | Ebene `lightning`, Radien, Bezugsort | Unit-Test |
| `fromWeatherStation` | `station`, `radiusKm`, `radar`, `radarMeta`, `warnings`, `stations`, `gauges` | Niederschlag, Warnungen, Punkte, Pegel | Unit-Test |
| `fromWeatherStationPro` | zusätzlich `lightning`, `wind`, `windField`, `motion`, `sections` | alle Ebenen | Unit-Test |
| `fromWeatherRouter` | `fields[{kind:'precipitation_rate',grid,provider,health,validAt,…}]` | Niederschlag mit Quellenzustand | Unit-Test |
| `gaugesToLayer` | Pegelliste mit Einheit, Bezug, Messzeit | Ebene `gauges`, Aktualität | Unit-Test |
| `pegelonlineToGauges` | geladene Stationsliste der PEGELONLINE-REST-API v2 | Pegelliste | Feldnamen laut [Dokumentation](https://www.pegelonline.wsv.de/webservice/dokuRestapi), **nicht an einer Live-Antwort** |

**Gefahrenfall Hochwasser:** `stateMnwMhw` von PEGELONLINE beschreibt die Lage zu langjährigen Mittelwerten. Er ist keine Warnung und färbt nie einen Gewässerabschnitt.

## Quellenverträge Gewässer (vorbereitet, nicht angebunden)
| Quelle | Liefert | In PME | Offen |
|---|---|---|---|
| WSV / PEGELONLINE | Wasserstände an Messstellen | `gauges` | Live-Antwort prüfen |
| BSH | Sturmflutwarnung und Wasserstandsvorhersage je Küstengebiet | `warnings`, `water-sections` mit `basis: official_warning` | Datenzugang, Gebietszuordnung |
| NLWKN und andere Landesdienste | Warnlage je Flussgebiet | `water-sections` mit `basis: official_section` | amtliche Zuordnung Gebiet → Linie |

Ohne amtliche Zuordnung zeigt PME nur die Messstelle.

---

## WeatherRouter (nicht an echten Antworten geprüft)

Gesichtet: `TheDaimos/weather-router-dev`, Zweig `WR-1.0.7.xx`, Commit `c421d7c` (nur gelesen). Frontend-Befehle über den HA-WebSocket:

| Befehl `weather_router/consumer/…` | PME-Layer | Stand in PME |
|---|---|---|
| `discovery`, `capabilities` | Freischaltung in der Anwendung | Aufgabe der Anwendung |
| `resolve`, `resolve_mosaic` | `precipitation` (bzw. Bildkacheln), `warnings` | TODO: Raster-/Kachelvertrag lesen und abbilden |
| `precipitation_motion`, `precipitation_nowcast` | `motion`, Zeitachse | TODO |
| `station_ring`, `station_series` | `points`, `wind-arrows` | `stationsToPoints` vorhanden |
| `gauges` | `gauges` | TODO: Feldnamen, Pegelbezug prüfen |
| `resolve_wind_field` | `wind-flow` | TODO: Gitterformat prüfen |
| `resolve_temperature_field` | – | Layer fehlt (PME-017) |
| `resolve_synoptic` | – | Layer fehlt (PME-018) |

`docs/INTEGRATION_CONTRACT.md` im Router ist älter als diese Befehle und friert keine Payloads ein. Deshalb nimmt `fromWeatherRouter` eine neutrale, hier festgelegte Form an; die Übersetzung der Router-Antwort gehört in die Anwendung.

### Bekannte Anforderungen an später
- WMS-Radar: PME kann heute Gitter (mm/h) zeichnen. Für DWD-Kacheln braucht es einen Kacheltyp; WSP hat dafür `radar-composite.js` / `radar-halo.js` als Vorlage.
- Flussabschnitte: Es braucht eine amtliche Zuordnung Warnung → Liniengeometrie. Ohne diese nur Warnfläche oder Pegel zeigen.
- Keine Abrufe in PME; der Router bleibt allein für Providerwahl, Frische und Fallback zuständig.
