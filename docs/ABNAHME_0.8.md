# Abnahmematrix · 0.8.0-dev

Vorgabe: [`design-master/PME-0.8/ACCEPTANCE_MATRIX.md`](design-master/PME-0.8/ACCEPTANCE_MATRIX.md). **ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch oder per Bild geprüft, mit **erfundenen Wetterdaten** und **Software-WebGL ohne Grafikkarte** (Chromium, Linux). Höhen und Geografie sind echt.

Tests: U = `tests/unit/`, P = `tests/parity/`, C = `tests/browser/cinematic.py`, E = `engine.py`, N = `nextgen.py`, S = `smoke.py`, V = `visual.py`, B = `tests/bench/`. Bilder: `docs/bilder/0.8.0-dev/`.

| ID | Ergebnis | Beleg | Bild | Offen |
|---|---|---|---|---|
| P0-01 | belegt | 0.7.0 (`cdde5e2`) vor Beginn unverändert geprüft: 75 Unit, 19 Parität, S ohne Fehler. Danach: Clustervergleich 19 Fälle, 120 Schritte, 0 Abweichungen, `golden.json` unverändert | – | `baseline.json` (Bildraster) wegen der gewollten Optik neu aufgenommen |
| P0-02 | belegt | N „P0-02“ (50.000 Blitze), C „LGT8-04“ (rund 22.000 im Zeitfenster, keiner erfunden oder doppelt), U Zuordnungsfelder ändern keine Zählung | `blitze/06` | |
| P0-03 | belegt | U amtliche Flächen unverändert, C Datenvergleich nach 30 s Bewegung, S Radien ändern die Kamera nicht | `gefahren/01` | echte DWD-Geometrien |
| P0-04 | belegt | U fehlender Typ, fehlende Wolke, fehlende Zuordnung; C Karte ohne Höhenquelle; N keine Abrufe nach außen | `gelaende/06`, `blitze/05` | |
| P0-05 | belegt | [Rechte Dritter](../THIRD_PARTY_NOTICES.md), Durchsicht der Änderungen | – | alte interne Bezeichner stehen weiter in der Versionsgeschichte; keine Umschreibung, wie vorgegeben |
| ATM8-01 | belegt | U Wiederholbarkeit aller zehn Körper; C Körper vollständig, unabhängig von der Kartengröße | `vergleich/01`, `03`, `04`, `10` bis `15` | |
| ATM8-02 | belegt | U stetiger Tagesgang | `vergleich/02` | |
| MOT8-01 | belegt | drei Verfahren gemessen (`tests/bench/bewegung.json`), D-23; drei sichtbare Stände der Bewegung und Form | `vergleich/20`, `21` | |
| MOT8-02 | belegt | C „MOT8-02“: Form ändert sich, Daten, Kartenbezug und umgebende Karte nicht | `vergleich/08`, Filme 01, 02 | |
| MOT8-03 | belegt | C vier Pausenarten, Bewegung reduzieren, kein Nachholen; Dauerlauf 15 und 30 Minuten | – | echte Geräte |
| MOT8-04 | belegt | C gleicher Zustand nach Rücksprung, zwei Stilwechseln und verlorenem Grafikkontext; U rückwärts gleich | – | Flackern bei echter Bildrate |
| MOT8-05 | teilweise | U ruhigere Schichtwolken, Qualitätsstufen im Bild | `vergleich/07` | Automatik auf Handy und Tablet |
| LGT8-01 | belegt | U Entscheidungstabelle, C vier Arten, ohne Ereignis und ohne Wolke | `vergleich/09`, `blitze/` | Quellen mit echtem Typ |
| LGT8-02 | belegt | U 39 Kanäle: nie unter der Basis, überwiegend im Körper; C Licht bleibt örtlich | `vergleich/30`, `blitze/01` | |
| LGT8-03 | belegt | U Verbindung nur mit Zuordnung, Fußpunkt genau am Ort; C Kanal endet am Bodenpunkt | `blitze/02`, `blitze/03` | |
| LGT8-04 | belegt | U ein Impuls, begrenzte Rate, kein Nachholen; N Stilwechsel und Neulieferung | `blitze/06`, Film 03 | |
| LGT8-05 | belegt | Zeichenreihenfolge (U), gedämpft in Gefahrenlage, Legende „Wolkeneffekte illustrativ“ | `blitze/07`, `blitze/08` | Christians Urteil |
| LIT8-01 | belegt | U gemeinsamer Zustand, Sonnenstand gegen bekannte Werte; C Licht folgt der betrachteten Zeit | Film 10 | |
| LIT8-02 | belegt | S Karte bei allen Neigungen | `vergleich/32` | |
| PREC8-01 | belegt | U Kern farb- und deckungsgleich, keine neuen Extremwerte, Kacheln ohne Naht; N Originalwert-Abfrage | `vergleich/05` | echte Radarkacheln |
| PREC8-02 | belegt | N ohne Raster kein Vorhang; U Vorhangraster | `vergleich/06`, `niederschlag/04` | |
| TER8-01 | belegt | C Höhen an bekannten Orten, Norddeutschland flach, ohne Quelle flache Karte; U Quellenangabe Pflicht | `gelaende/` | Höhen nur 900 m fein |
| TER8-02 | belegt | C Ort und Bildpunkt stimmen im Gebirge überein, Draufsicht deckungsgleich | `gelaende/08` | Aura der Radien liegt auf Standorthöhe, nicht auf jedem Hang |
| HYD8-01 | belegt | C Glanz nur auf Wasser, in der Draufsicht keiner | `wasser/` | OpenFreeMap-Wasser nur in der CI gezeichnet, nicht angesehen |
| HYD8-02 | belegt | U Abschnitte nur mit amtlicher Grundlage; Pegel ändert keine Linie | `wasser/02` | echte Quellen |
| UX8-01 | belegt | N Ansichten, U Classic ohne neue Effekte, C Schalterblock | `ansichten/` | |
| UX8-02 | belegt | S 15 Fenstergrößen | `geraete/` | echte Touch-Geräte |
| UX8-03 | belegt | [Grafikinventar](GRAFIKINVENTAR.md): Wind 6×, bei Sturm 4,6× | `geraete/11` | |
| PERF8-01 | teilweise | [PERFORMANCE.md](PERFORMANCE.md) | – | nur ohne Grafikkarte; Bildrate und Grafikspeicher auf Geräten |
| PERF8-02 | belegt | Dauerläufe 15 und 30 Minuten, E Stilzyklen, N zwei Karten | – | |
| PERF8-03 | **offen** | – | – | Android, iPhone, iPad, Desktop-Grafikkarte, Wärme, Akku |
| DOC8-01 | belegt | zehn Konzepttafeln, Vorher/Nachher, Überarbeitungen | `konzeptvergleich/` | Christians Urteil |
| DOC8-02 | belegt | [Bericht](BERICHT_CHATGPT.md), CI, Paketmanifest | – | |

**Punkte aus 0.7:** Unit-, Paritäts- und Browserprüfungen der [Matrix 0.7](ABNAHME_0.7.md) laufen vollständig weiter. Angepasst wurden nur Prüfungen, deren Verhalten sich gewollt geändert hat: ein statt zwei Lichtimpulse, Kanal nur mit geliefertem Typ, neue Namen der Schalter im Labor.
