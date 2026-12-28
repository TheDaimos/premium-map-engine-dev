# Integrationskonzept Weather Station Premium

**Umgesetzt mit PME-01 (28.12.2026) in 3.9.0 DEV, Pilot DWD-Karte.** Maßgeblich ist jetzt der Bericht im Repository der Wetterstation, `docs/WSP-V3.9.0-KARTENENGINE.md`. Der Text darunter ist das Konzept davor.

**Grundlage:** 3.8.65 DEV, Linie WSP-3.8.xx, Commit `182ba4a`, nur gelesen. Ebenfalls in Entwicklung; vor Beginn neu lesen. Regel der Anwendung: Sie muss ohne jeden Zusatz vollständig funktionieren. In Weather Station Premium wurde nichts verändert.

## Was heute da ist
| Thema | Fundstelle (`www/runtime/…`) |
|---|---|
| Eigene Karte: MapLibre 6.6.0 mitgeliefert, Stile von OpenFreeMap | `dwd-map.js` (`loadMapLibre`, `styleFor`) |
| Aufbau, Aktualisierung, Abbau | `mountDwdMap`, `updateDwdMap`, `destroyDwdMap`, `setDwdMapStyle` |
| Radar DWD/OPERA mit Anmeldung im Kopf | `radar-halo.js`, `radar-opera.js`, `radar-composite.js` |
| Warnflächen und Auswahl | `mapFeatures`, `state.onWarningSelect` |
| Zustand am Element | `data-map-state`: `loading`, `ready`, `no_webgl`, `no_location`, `load_error`, `style_error` |
| WeatherRouter | `pro-diagnostics.js` |

## Anbindung
1. **Rendererwahl** neben „Kartenstil“: „Eigene Karte“ (Vorgabe) oder „Premiumkarte“.
2. **Weiche** um `mountDwdMap`, `updateDwdMap`, `destroyDwdMap`: Diese drei Funktionen bilden bereits eine Kartenschnittstelle. Die PME-Fassung bekommt dieselben Aufrufe.
3. **Handshake:** `weather_station_premium`, Version aus `build_info`, Pflicht `core.map`, `data.weather_station`; Wunsch: Radar, Warnflächen, Synoptik, Pegel, Himmel.
4. **Daten:** Antworten des WeatherRouter an `adapters.fromWeatherStation`, danach `applyAdapted`. Kacheln über die Ladefunktion mit `Authorization` im Kopf, nie in der Adresse.
5. **Auswahl:** `select` an `onWarningSelect`.
6. **Zustände:** Rückfallgrund zusätzlich zu `data-map-state` in der vorhandenen Diagnose zeigen.

## Zwei Fassungen von MapLibre
Beide sind 6.6.0. Die PME lädt trotzdem ihre eigene Kopie mit eigenem Worker: So kann keine Seite der anderen Protokolle oder Worker-Adressen verstellen. Kosten: einmal etwa 1,2 MB, danach aus dem Browser-Cache.

## Stile, Grafiken, Datenverträge
Platin, Bronze, Graphit und Mitternachtsblau heißen in der PME gleich; Hell, Farbig, Kräftig, Dunkel und Nachtblau haben keinen direkten Partner und brauchen eine Zuordnung. Vorrang DWD vor OPERA ist in der PME gleich geregelt. Symbole, Uhr und Mondbilder bleiben in der Anwendung. Datenverträge: `pme.layers` 1, `weather_router.consumer` 1 und 2.

## Profile
`WSP-DEV` für den Versuch, `WSP-STABLE` nach Abnahme. Kleine und große Karte sind zwei Instanzen und dürfen verschiedene Profile haben.

## Lücken
- Warnflächen mit Zeitraum „vorhergesagt“ und Verlauf (`warningHistory`) gegen die PME-Darstellung abgleichen.
- Vorschaubilder der Stile rendert die Anwendung heute mit eigener Karte; mit PME `createSnapshots`.
- Die kleine Karte in der Übersicht soll nicht ständig rechnen: Profil mit `motion: static` und einfacher Qualität vorsehen.

## Rückfall und Verifikation
Jede Störung führt zu `mountDwdMap` in heutiger Form mit sichtbarem Grund; die Einstellung bleibt. Prüfen: Betrieb ohne Integration unverändert, gleiche Warnflächen und Radarzeit in beiden Karten, Kartenauswahl, Stilwechsel, Umhängen im Dashboard, PRO-Ansicht, iPhone und iPad.

Reihenfolge: nach dem Pilot mit GewitterRadar, mit eigenem Auftrag.
