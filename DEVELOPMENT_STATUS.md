# Entwicklungsstand · 0.6.0-dev · 24.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md). Nichts ist ACCEPTED. Rückfallstand: 0.5.0-dev, Commit `0ac44e5`.

## Geprüft (Cloud-Umgebung, Software-WebGL, Offline-Grundkarte)
| Prüfung | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/unit/*.test.mjs` | Fachsperren, Cluster, Atmosphäre, Adapter | 50/50 |
| `node tests/parity/run.mjs --ref …` | direkter Vergleich mit dem GewitterRadar-Original | 19 Fälle, 120 Schritte, 0 Abweichungen |
| `node --test tests/parity/golden.test.mjs` | Vergleich mit aufgezeichneter Referenz | 19/19 |
| `python3 tests/browser/smoke.py` | 15 Fenstergrößen (DPR 1–3, hoch und quer), 22 Szenarien, 9 Stile, Bedienung | 0 Fehler |
| `python3 tests/browser/engine.py` | Cluster-Bedienung, Zeitreise, GL-Zustand, Kontextverlust, Lebenszyklus, Pausen, Touch | 0 Fehler |
| `python3 tests/browser/visual.py` | 20 feste Ansichten gegen Farbraster | 0 Fehler |
| `tests/browser/openfreemap.py` (nur in CI, mit Netz) | echte Kacheln, neun Stile | 0 Fehler |
| `tests/bench/` | bis 50.000 Blitze, fünf Wolkenstufen | [PERFORMANCE.md](docs/PERFORMANCE.md) |

## Ungeprüft – bitte auf echten Geräten
1. Android, iPhone, iPad, Home-Assistant-Companion-App: Bildrate, Wärme, Akku mit Wolken und Blitzen; welche Stufe „Automatisch“ wählt.
2. Safari/WebKit, Firefox, Edge: nur Chromium wurde geprüft.
3. OpenFreeMap-Grundkarte mit den neuen Stilen ansehen. CI hat sie für alle neun Stile geladen und Gewässer, Straßen, Grenzen, Landkreise und Orte gezählt; das Aussehen hat noch niemand beurteilt.
4. Kontextverlust auf dem Handy (App lange im Hintergrund).
5. Safe Areas und Vollbild auf dem iPhone.
6. Einbettung im Shadow DOM und strenge CSP.
7. Adapter an echten Antworten.
