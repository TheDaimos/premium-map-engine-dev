# Abnahmematrix · 0.9.0-dev

Vorgabe: Auftrag „Real Weather, Performance & Integration Readiness“ vom 27.12.2026. **ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch oder per Bild geprüft, mit **erfundenen Werten** und **Software-WebGL ohne Grafikkarte**. „Offen“ heißt: hier nicht prüfbar.

Prüfungen: U `tests/unit/`, K `tests/contract/`, P `tests/parity/`, R `tests/browser/real.py`, M `embed.py`, I `images.py`, C `cinematic.py`, N `nextgen.py`, E `engine.py`, S `smoke.py`, V `visual.py`, B `tests/bench/`. Bilder: `docs/bilder/0.9.0-dev/`.

| Nr. | Punkt des Auftrags | Ergebnis | Beleg | Offen |
|---|---|---|---|---|
| 1.1 | 0.8.0 gesichert und dokumentiert | belegt | Commit `4ee8028`, [Bericht](BERICHT_0.8.md), [Matrix](ABNAHME_0.8.md), Paket neu erzeugt: SHA-256 `2a0e553c…e04c`, 479.673 Byte | Versions-Tag: Der Zugang dieser Umgebung lässt keine Tags zu |
| 1.2 | Funktionen, Design, Qualitätsstufen erhalten | belegt | V 35 Ansichten gegen die **unveränderte** Referenz aus 0.8; 22 Aufnahmen in voller Auflösung gegen 0.8; I `images.py` kein Kartenbild fehlt; C, N, E, S | vier ersetzte Adapter, siehe [Umstieg](ADAPTER.md#umstieg-von-08) |
| 1.3 | Cluster-Parität | belegt | P direkt gegen GewitterRadar: 19 Fälle, 120 Schritte, 0 Abweichungen; Referenzdatei unverändert | |
| 1.4 | Keine Änderung an Anwendungen, Home Assistant, VM101, VM109, DRA | belegt | geschrieben wurde nur in dieses Repository; WeatherRouter, GewitterRadar und Weather Station nur gelesen | |
| 2.1 | Leistung, Speicher, Stilwechsel | belegt | B `ressourcen.py`, `vergleich.py`; [Zahlen](PERFORMANCE.md) | echte Grafikhardware |
| 2.2 | Automatische Qualität, Kontextverlust | belegt | U Regler, C und R nach Kontextverlust gleiches Bild | Verhalten auf Handy und Tablet |
| 2.3 | Erst aufräumen, Codebudget | belegt | 0.9 blieb mit 399.911 Byte unter der damaligen Grenze von 400 kB | Grenze danach auf Christians Entscheidung entfallen (D-36) |
| 2.4 | Gerätediagnose | belegt | R „DIAG“ | Werte von Christians Geräten |
| 3.1 | DWD- und OPERA-Radar | belegt | U, R „REAL“; K Vorrangregel: 1.572.864 Bildpunkte, 0 Abweichungen zu GewitterRadar | echte Kacheln |
| 3.2 | Amtliche Warnflächen | belegt | U dieselbe Geometrie, R „WARN“ | echte Meldungen |
| 3.3 | Blitzdaten | belegt | U „kein Blitztyp aus der Ereignisliste“, R „LGT“ | |
| 3.4 | Historie und Wiedergabe | belegt | R „TIME“: Rückblick, Lücke, keine Prognose | welche zurückliegenden Bilder der Router liefert (`at_time`), ist nicht erprobt |
| 3.5 | Wind- und Temperaturfelder | belegt | U Ausrichtung, Lücken, Einheit | |
| 3.6 | Synoptik | belegt | U drei Antworten, Zugseite nur mit Freigabe | fachliche Sichtprüfung |
| 3.7 | Pegel und Hochwasser | teilweise | U, R „GAUGE“ | Router 1.0.7 bietet keinen Abruf der gespeicherten Pegelreihen; amtliche Zuordnung zu Uferlinien fehlt |
| 3.8 | PME ruft nichts ab | belegt | N kein Aufruf nach außen; M Abrufe nur über die Ladefunktion | |
| 3.9 | Testdaten nie als Messdaten | belegt | R alle Ebenen als Simulation gekennzeichnet; Quellenzeilen „ERFUNDEN“ | |
| 4.1 | Wetterembleme | belegt | `echtdaten/10`, `11` | Christians Urteil |
| 4.2 | Ganglinie und Prognosekurve | belegt | U, R „GAUGE“; `echtdaten/08`, `09`, `17` | |
| 4.3 | Zeitreise mit Radarverlauf | belegt | R „TIME“; Film 11 | |
| 4.4 | Datenqualität und Teilverfügbarkeit | belegt | R „QUAL“; `echtdaten/12` | |
| 4.5 | Feinere Höhenquelle vorbereitet | belegt | [HOEHENQUELLEN.md](HOEHENQUELLEN.md), Selbsttest 0,23 m | Daten nicht eingebunden |
| 4.6 | Weser, Hunte, Elbe berücksichtigt | belegt | `echtdaten/08`, Roadmap PME-021 | eigener Auftrag |
| 4.7 | Nichts erfunden | belegt | U, R: fehlende Fläche, Stufe, Prognose und Messung bleiben leer und werden genannt | |
| 5.1 | Shadow DOM, CSP, Worker, mehrere Karten, Lebenszyklus | belegt | M | Safari, Firefox im Alltag |
| 5.2 | Mobile Browser | teilweise | M, R, S Handygrößen in Chromium | **kein echtes Gerät** |
| 5.3 | Adapter und Dokumentation | belegt | [ADAPTER.md](ADAPTER.md), [INTEGRATION.md](INTEGRATION.md), [API.md](API.md) | |
| 5.4 | Keine Einbindung | belegt | siehe 1.4 | |
| 6.1 | Zehn Zielbilder, Wolken, Licht, Gelände | belegt | V; `konzeptvergleich/`, `vergleich/10–18` (0.8 neben 0.9) | Christians Urteil |
| 6.2 | Darstellung und amtliche Information unterscheidbar | belegt | Legende, Kennzeichnung je Ebene, Datenstand im Bild | |
| 7.1 | Commits, Tests, Dokumentation, Bericht | belegt | Verlauf auf `main`, CI | |
| 7.2 | Kein FINAL, kein ACCEPTED | belegt | Version `0.9.0-dev` | |

**Angepasste Prüfungen:** Tests der entfallenen Adapter wurden durch Tests gegen Router-Antworten ersetzt; die Prüfung „Datenlücke bleibt Lücke“ nutzt jetzt die Zeitmaschine. Fachliche Sperren wurden nicht gelockert.
