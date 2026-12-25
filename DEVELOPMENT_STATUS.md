# Entwicklungsstand · 0.7.0-dev · 25.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md) · Nachweis je Abnahmepunkt: [docs/ABNAHME_0.7.md](docs/ABNAHME_0.7.md). Nichts ist ACCEPTED. Rückfallstand: 0.6.0-dev, Commit `486181a`.

## Geprüft (Cloud-Umgebung, Software-WebGL, Offline-Grundkarte, erfundene Daten)
| Prüfung | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/unit/*.test.mjs` | Fachsperren, Cluster, Wolkenkörper, Synoptik, Zeitmodell, Niederschlag, Ansichten, Adapter | 75/75 |
| `node tests/parity/run.mjs --ref …` | direkter Vergleich mit dem GewitterRadar-Original | 19 Fälle, 120 Schritte, 0 Abweichungen |
| `node --test tests/parity/golden.test.mjs` | Vergleich mit aufgezeichneter Referenz (unverändert) | 19/19 |
| `tests/browser/smoke.py` | 15 Fenstergrößen, 42 Szenarien, 10 Stile, Bedienung | 0 Fehler |
| `tests/browser/engine.py` | Cluster-Bedienung, Zeitreise, GL-Zustand, Kontextverlust, Lebenszyklus, Pausen, Touch | 0 Fehler |
| `tests/browser/nextgen.py` | 28 Abnahmefälle 0.7, darunter 50.000 Blitze, Shaderfehler, zwei Karten, Ersatzkarte | 0 Fehler |
| `tests/browser/visual.py` | 29 feste Ansichten; Referenz wegen der neuen Optik neu aufgenommen | Referenz |
| `tests/browser/engines.py` (nur CI) | Firefox 155 und WebKit 26.6 unter Linux | zeichnet |
| `tests/browser/openfreemap.py` (nur CI, mit Netz) | echte Kacheln | 0 Fehler |
| `tests/bench/` | bis 50.000 Blitze, fünf Wolkenstufen, 15 Minuten Dauerlauf | [PERFORMANCE.md](docs/PERFORMANCE.md) |

## Ungeprüft – bitte auf echten Geräten
1. Android, iPhone, iPad, Home-Assistant-Companion-App: Bildrate, Wärme, Akku in „Storm 3D“; welche Stufe „Automatisch“ wählt.
2. Safari auf iPhone, iPad, Mac sowie Edge.
3. OpenFreeMap-Grundkarte mit Schummerung und dem Stil „Horizont“ ansehen.
4. Kontextverlust auf dem Handy (App lange im Hintergrund), Safe Areas, Vollbild auf dem iPhone.
5. Einbettung im Shadow DOM und strenge CSP (zwei Worker; ohne Worker rechnet der Hauptthread).
6. Adapter an echten Antworten; fachliche Sichtprüfung der Synoptik.
