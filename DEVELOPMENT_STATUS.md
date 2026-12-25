# Entwicklungsstand · 0.8.0-dev · 25.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md) · Nachweis je Abnahmepunkt: [docs/ABNAHME_0.8.md](docs/ABNAHME_0.8.md). Nichts ist ACCEPTED. Rückfallstand: 0.7.0-dev, Commit `cdde5e2`.

## Geprüft (Cloud-Umgebung, Software-WebGL, Offline-Grundkarte, erfundene Wetterdaten)
| Prüfung | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/unit/*.test.mjs` | Fachsperren, Cluster, Wolkenkörper, Bewegung, Blitzarten, Licht, Gelände, Synoptik, Zeitmodell, Adapter | 87/87 |
| `node tests/parity/run.mjs --ref …` | direkter Vergleich mit dem GewitterRadar-Original | 19 Fälle, 120 Schritte, 0 Abweichungen |
| `node --test tests/parity/golden.test.mjs` | Vergleich mit aufgezeichneter Referenz (unverändert) | 19/19 |
| `tests/browser/smoke.py` | 15 Fenstergrößen, 62 Szenarien, 10 Stile, Bedienung | 0 Fehler |
| `tests/browser/engine.py` | Cluster-Bedienung, Zeitreise, GL-Zustand, Kontextverlust, Lebenszyklus, Pausen, Touch | 0 Fehler |
| `tests/browser/nextgen.py` | 28 Abnahmefälle 0.7, darunter 50.000 Blitze, zwei Karten, Ersatzkarte | 0 Fehler |
| `tests/browser/cinematic.py` | Abnahmefälle 0.8: Bewegung, Blitzarten, Gelände, Wasser, Licht, Kontextverlust | 0 Fehler |
| `tests/browser/visual.py` | 35 feste Ansichten; Referenz wegen der gewollten neuen Optik neu aufgenommen, Vorher/Nachher in der Galerie | @@VISUAL@@ |
| `tests/browser/engines.py` (nur CI) | Firefox und WebKit unter Linux | zeichnet |
| `tests/browser/openfreemap.py` (nur CI, mit Netz) | echte Kacheln | 0 Fehler |
| `tests/bench/` | 0.7 gegen 0.8, Bewegungsverfahren, 15 und 30 Minuten Dauerlauf | [PERFORMANCE.md](docs/PERFORMANCE.md) |

## Ungeprüft – bitte auf echten Geräten
1. Android, iPhone, iPad, Home-Assistant-Companion-App: Bildrate, Wärme, Akku in „Storm 3D“ mit Bewegung und mit 3D-Gelände; welche Stufe „Automatisch“ wählt.
2. Safari auf iPhone, iPad, Mac sowie Edge.
3. OpenFreeMap-Grundkarte mit dem Stil „Horizont“ ansehen, besonders den Wasserglanz.
4. Kontextverlust auf dem Handy (App lange im Hintergrund), Safe Areas, Vollbild auf dem iPhone.
5. Einbettung im Shadow DOM und strenge CSP (zwei Worker; ohne Worker rechnet der Hauptthread).
6. Adapter an echten Antworten; fachliche Sichtprüfung der Synoptik.
