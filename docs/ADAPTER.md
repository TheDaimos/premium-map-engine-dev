# WeatherRouter-Adapter (Vorbereitung, nicht an echten Antworten geprüft)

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

`docs/INTEGRATION_CONTRACT.md` im Router ist älter als diese Befehle und friert keine Payloads ein. Deshalb gibt es hier **keine** Abbildung, die Felder errät.

## Bekannte Anforderungen an später
- WMS-Radar: PME kann heute Gitter (mm/h) zeichnen. Für DWD-Kacheln braucht es einen Kacheltyp; WSP hat dafür `radar-composite.js` / `radar-halo.js` als Vorlage.
- Flussabschnitte: Es braucht eine amtliche Zuordnung Warnung → Liniengeometrie. Ohne diese nur Warnfläche oder Pegel zeigen.
- Keine Abrufe in PME; der Router bleibt allein für Providerwahl, Frische und Fallback zuständig.
