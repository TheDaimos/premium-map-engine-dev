# Abnahmematrix · 0.7.0-dev

Vorgabe: [`design-master/PME-0.7/ACCEPTANCE_MATRIX.md`](design-master/PME-0.7/ACCEPTANCE_MATRIX.md). **ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch oder per Bild geprüft, mit **erfundenen Daten** und **Software-WebGL ohne Grafikkarte** (Chromium, Linux). „Teilweise“ und „Offen“ nennen den Grund.

Tests: U = `tests/unit/`, P = `tests/parity/`, E = `tests/browser/engine.py`, N = `nextgen.py`, S = `smoke.py`, V = `visual.py`, B = `tests/bench/`. Bilder: `docs/bilder/0.7.0-dev/`.

| ID | Ergebnis | Beleg | Bild | Offen |
|---|---|---|---|---|
| P0-01 | belegt | 0.6.0 unverändert vor Beginn geprüft: 69 Unit/Parität, 19 Fälle/120 Schritte, E und V ohne Fehler; die Paritätsreferenz `golden.json` ist unverändert | – | `baseline.json` (Bildraster) wurde wegen der gewollten neuen Optik neu aufgenommen |
| P0-02 | belegt | N „P0-02“ (50.000 Blitze, Zoom, Neigung, Auswahl angehobener Cluster), E Zeitreise, P | `ansichten/01` | |
| P0-03 | belegt | S „Radien ändern die Kamera nicht“ | – | |
| P0-04 | belegt | U „ungültige Warnung wird gemeldet“, N „PREC-01“, Szenarien V, W16 | `niederschlag/03` | |
| P0-05 | belegt | U Löcher/Mehrfachflächen, Gewässer nur mit `basis` | `gefahren/01`, `gefahren/05` | echte DWD-Geometrien |
| P0-06 | belegt | E GL-Zustand und Kontextverlust, N Shaderfehler, Abbau während Wiederherstellung, Ersatzkarte | `geraete/11` | |
| P0-07 | belegt | N „keine Abrufe außerhalb der eigenen Dateien“ | – | |
| ATM-01 | belegt | U Aufbau der Gewitterwolke | `vergleich/03`, `vergleich/04` | |
| ATM-02 | belegt | U Wiederholbarkeit aller zehn Körper | `vergleich/01`, `vergleich/02` | |
| ATM-03 | belegt | N „ATM-03“, U Vorhangraster | `vergleich/06` | |
| ATM-04 | belegt | N „ATM-04“ (zwei Ereignisse, zwei Impulse trotz Stilwechsel und Neulieferung), E Bewegung reduzieren | `atmosphaere/07`, Film 03 | |
| ATM-05 | belegt | N „ATM-05“: Bildabweichung 0,00 nach Kamera- und Zeitsprung | `atmosphaere/04` | Flackern bei echter Bildrate |
| ATM-06 | belegt | N „ATM-06“, U Zeichenhierarchie | `gefahren/02` | |
| SYN-01 | belegt | U Vertrag, Einheiten, Stationsdruck abgelehnt | `synoptik/08` | |
| SYN-02 | belegt | U Sattel, Plateau, Lücke, Umlauf, Datumsgrenze, Zahlenabstand | `synoptik/01` | |
| SYN-03 | belegt | U Seiten aller vier Typen, N Auswahl nach vier Drehungen | `synoptik/04`, `synoptik/05` | |
| SYN-04 | belegt | U Fiedern, N Lauf und Gültigkeit | `synoptik/06` | |
| TIME-01 | belegt | U vor/zurück, E gleiche Cluster nach Rücksprung, N Bildvergleich | Film 04 | Live-Cluster werden wie im Original gedämpft nachgeführt; exakt wiederholbar ist die Wiedergabe |
| TIME-02 | belegt | U Lücke, Lauf, Kenntnisstand, Sommerzeit; N Laufwechsel und Lücke | `zeitreise/03`, `synoptik/07` | |
| TIME-03 | belegt | U Zugbahn mit Lücke, Prognose, Unsicherheit | `zeitreise/04` | |
| TIME-04 | belegt | N schnelles Springen, abgebrochene Vorschau; U Lader | – | |
| TIME-05 | belegt | 15 Minuten Dauerlauf ohne Speicherzuwachs (`B/soak.py`), N Vorschaubilder | `zeitreise/01` | echte Geräte; kleine MapLibre-Reste je Stilwechsel ([Leistung](PERFORMANCE.md#dauerlauf)) |
| PREC-01 | belegt | U fünf Zustände | `niederschlag/03` | |
| PREC-02 | belegt | U Kern farb- und deckungsgleich | `vergleich/05` | |
| PREC-03 | belegt | U keine neuen Extremwerte, N Abfrage in allen Darstellungen gleich | `vergleich/05` | |
| PREC-04 | teilweise | U Kacheln: „Weich“ über zwei Kacheln gleich dem ganzen Feld | `niederschlag/02` | echte, freigegebene Radarkacheln |
| PREC-05 | belegt | Szenarien W15, Q; Text „keine Messung“ | `gefahren/02`, `gefahren/03` | |
| UX-01 | belegt | N fünf Darstellungen, Auswahl und Karte bleiben | `ansichten/`, Film 06 | |
| UX-02 | belegt | S 15 Fenstergrößen, Überlappung, Überlauf; E Touch | `geraete/` | echte Touch-Geräte |
| UX-03 | belegt | zehn Stile, [Grafikinventar](GRAFIKINVENTAR.md) | `stile/`, `geraete/10` | Wolken und Schummerung sind ausdrücklich keine 4×-Grafiken |
| PERF-01 | teilweise | [PERFORMANCE.md](PERFORMANCE.md) | – | Ziel 30/60 Bilder/s **nicht nachgewiesen**, nur ohne Grafikkarte gemessen |
| PERF-02 | belegt | E 6 Stilzyklen, 8× öffnen/schließen; N zwei Karten | – | |
| PERF-03 | **offen** | WebKit 26.6 und Firefox 155 unter Linux in der CI: Wolken, Cluster, Radar, Synoptik, Küste gezeichnet (`engines.py`) | – | Android, iPhone, iPad, Safari, Edge, echte Grafikkarte |
| DOC-01 | belegt | [Bericht](BERICHT_CHATGPT.md), Konzepttafeln | `konzeptvergleich/` | Christians Urteil |
| DOC-02 | belegt | CI, Paketmanifest mit SHA-256 | – | |
