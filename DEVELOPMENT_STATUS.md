# Entwicklungsstand · 0.9.0-dev · 27.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md) · Nachweis je Punkt: [docs/ABNAHME_0.9.md](docs/ABNAHME_0.9.md). Nichts ist ACCEPTED, auch 0.8 nicht. Rückfallstand: 0.8.0-dev, Commit `4ee8028`.

## Geprüft (Cloud-Umgebung, Software-WebGL, Offline-Grundkarte, erfundene Wetterdaten)
| Prüfung | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/unit/*.test.mjs` | Fachsperren, Cluster, Wolken, Licht, Synoptik, Zeit, Adapter gegen Antworten des WeatherRouter 1.0.7 | 96/96 |
| `node tests/parity/run.mjs --ref …` | direkter Vergleich mit dem GewitterRadar-Original | 19 Fälle, 120 Schritte, 0 Abweichungen |
| `node --test tests/parity/golden.test.mjs` | aufgezeichnete Referenz, unverändert | 19/19 |
| `node tests/contract/ausschluss.mjs …` | DWD/OPERA-Vorrang gegen GewitterRadar | 1.572.864 Bildpunkte, 0 Abweichungen |
| `tests/browser/smoke.py` | 15 Fenstergrößen, 74 Szenarien, 10 Stile, Bedienung | 0 Fehler |
| `tests/browser/engine.py`, `nextgen.py`, `cinematic.py` | alle Prüfungen aus 0.6 bis 0.8 | 0 Fehler |
| `tests/browser/real.py` | Radar, Verlauf, Warnungen, Ganglinie, Datenqualität, Gerätediagnose | 0 Fehler |
| `tests/browser/embed.py` | Shadow DOM, strenge CSP, drei Karten, Umhängen, Abbau, ohne Worker, Handygröße | 0 Fehler |
| `tests/browser/images.py` | kein Symbol und keine Zahl ohne Bild nach Zoom-, Zeit- und Stilwechseln | 0 Fehler |
| `tests/browser/visual.py` | 35 Ansichten gegen die Bildreferenz von 0.8; nach dem Einbau des DGM200 nur die unteren zwei von 16 Bildreihen erneuert (dort stand der alte Quellenvermerk) | 0 Fehler |
| `scripts/dem-geotiff.py --pruefen` | Höhenumwandlung | größte Abweichung 0,23 m |
| CI | alles oben, dazu Firefox und WebKit unter Linux und OpenFreeMap mit Netz | siehe Actions |

**Einmalige Auffälligkeit:** In einem von mehreren Läufen von `smoke.py` brach Chromium wegen Speichermangels des Prüfrechners ab (8 GB, Software-Grafik). Die Wiederholung lief fehlerfrei, in der CI trat es nicht auf. Der Speicherverlauf über alle Szenarien gleicht 0.8 (Spitze 2,9 gegen 2,7 GB) und fällt danach wieder. Die Ursache ist nicht geklärt.

## Ungeprüft – bitte auf echten Geräten oder in einer Anwendung
1. **Keine echte Wettermessung war beteiligt.** Die Antwortformen stammen aus dem Quelltext des WeatherRouter 1.0.7, die Werte sind erfunden.
2. Android, iPhone, iPad, Companion-App: Bildrate, Wärme, Akku, gewählte Stufe. Dafür „Gerätediagnose“ im Labor öffnen, Messlauf starten, Bericht kopieren.
3. Safari auf iPhone, iPad, Mac sowie Edge.
4. Kontextverlust auf dem Handy (App lange im Hintergrund), Vollbild auf dem iPhone, Wischen über eine Karte in einer scrollenden Seite.
5. OpenFreeMap-Grundkarte ansehen, besonders den Wasserglanz.
6. Fachliche Sichtprüfung der Synoptik.
