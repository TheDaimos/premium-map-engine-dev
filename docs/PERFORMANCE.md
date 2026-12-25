# Leistung und Rechenbudgets · 0.8.0-dev

**Messumgebung:** Cloud-Rechner, 2 Kerne, **keine Grafikkarte** (Software-WebGL, llvmpipe), Chromium per Playwright, 1100×750. Die Zeichenzeiten taugen nur zum Vergleich untereinander. Auf echten Geräten ist nichts gemessen.

## Cluster-Engine (reines Rechnen, Node 22, Median aus 9)
`node tests/bench/cluster-bench.mjs`

| Blitze | Einlesen | Aktualisierung | Zoomwechsel | Einzelansicht | Cluster |
|---|---|---|---|---|---|
| 100 | 0,04 ms | 1,6 ms | 0,8 ms | 0,1 ms | 94 |
| 1.000 | 0,3 ms | 10,4 ms | 8,0 ms | 0,8 ms | 491 |
| 5.000 | 0,5 ms | 10,6 ms | 27,7 ms | 2,2 ms | 634 |
| 10.000 | 0,9 ms | 13,2 ms | 42,7 ms | 4,2 ms | 659 |
| 50.000 | 10,9 ms | 42,7 ms | 84,1 ms | 28,6 ms | 673 |

Vollständigkeit: In jeder Stufe ist die Summe aus Clustermitgliedern und Einzelblitzen gleich der Zahl der Blitze im Zeitfenster.

## Wolken: 0.7 gegen 0.8
`python3 tests/bench/vergleich.py <0.7-Arbeitskopie>`, gleiche Szene, Kamera und Auflösung, ruhende Wolke, Median aus 14 Bildern. Rohwerte mit p95: [`tests/bench/vergleich.json`](../tests/bench/vergleich.json).

| Stufe | Wolken | Bildpuffer | Grundschritte 0.7 / 0.8 | 0.7.0 | 171 ms |
| 0.8.0 ohne Wasserglanz | 210 ms |
| 0.8.0 mit Wasserglanz | 247 ms |
| 0.8.0 zusätzlich Gelände in 3D | 583 ms |

**Bewegung** (480×360, Eco): 5,8 Schritte je Sekunde bei 17 ms je Wolkenbild; angehalten 0 Bilder in 3 Sekunden. „Automatisch“ wählt hier ebenfalls Eco.

**Grafikspeicher** (Speicherzuwachs des Browsers, geschätzt): rund 520 MB mit Gelände, 0.7 rund 450 MB. Vor dem Bündeln der eigenen Ebenen waren es rund 1,1 GB.

**Ehrliche Einordnung:** Ein Wolkenbild kostet 1,6- bis 2,1-mal so viel wie in 0.7, ein Kartenbild mit 3D-Gelände gut das Dreifache. Die Ziele (Handy 30, Desktop 60 Bilder/s) sind **nicht nachgewiesen**; dafür braucht es echte Grafikhardware. Reicht die Zeit nicht für zwei Bewegungsschritte je Sekunde, ruht die Wolke, statt zu ruckeln.

- **Automatisch** beginnt bei „Mittel“ und regelt nach der gemessenen GPU-Zeit (Zeitabfrage; sonst Zeit bis zum Fence). Ziel ≤ 10 ms, rasch herunter, langsam hinauf. Kernzahl und Gerätename spielen keine Rolle.
- Während der Kamerabewegung eine Stufe sparsamer, ohne Verfeinerung. Ruhende Wolken ohne Animation: nach der Verfeinerung kein Rechnen mehr (geprüft).
- Wolkenkörper: einmal je Kennung, Profil und Licht im Worker, hier 30–460 ms und 0,7–4,8 MB je Volumen; Vorrat höchstens 24.
- Mehrere große Gebiete teilen sich ein Schrittbudget; die kleinsten Gebiete über der Obergrenze entfallen.
- Wolkenbewegung höchstens 15 Schritte/s und höchstens ein Viertel der Zeit. Verborgener Tab, geschlossene oder weggescrollte Karte, ausgeschaltete Ebene: keine Bilder (geprüft).
- Vorschaubilder der Zeitleiste: eine Hilfskarte, höchstens sechs Bilder, danach abgebaut.
- Blitzlicht wird je Ereignis höchstens dreimal in halber Auflösung gerechnet und danach nur gedimmt.
- Fachinformationen hängen von keiner Qualitätsstufe ab.

## Dauerlauf
`python3 tests/bench/soak.py 15` und `30`: Bewegung, Blitze, Gelände und Wiedergabe im Minutenwechsel, dazu Stil- und Ansichtswechsel und ein Kontextverlust; 480×420, Eco. Protokoll je Minute.

| | 15 Minuten, Endstand | 30 Minuten, vorletzter Stand |
|---|---|---|
| Skriptspeicher mit bewegten Wolken | 142–154 MB; Minute 11 und 13 gleich | 142–156 MB; ab Minute 11 von 154,3 auf 155,6 MB |
| Bilder in 4 s: bewegt / verborgen / Effekte aus | 11 / 0 / 0 | 10 / 0 / 0 |
| Fehler | 0 | 0 |

- Ein erster 15-Minuten-Lauf deckte einen Fehler beim Kontextverlust mit 3D-Gelände auf; beide Läufe der Tabelle enthalten die Behebung.
- Nach dem 30-Minuten-Lauf änderten sich nur Schrittweiten und Regenvorhang im Wolkenshader, eine Diagnosezahl, die Quellenzeile und Abstände im Labor.
- **Stilwechsel:** Im 30-Minuten-Lauf wuchsen zwischen Minute 11 und 30 Texturen von 231 auf 273, Puffer von 253 auf 312 und Vertexlisten von 169 auf 258. Solche kleinen Reste hinterlässt MapLibre auch ohne PME; sie werden erst mit `destroy()` frei. Programme (14) und Zeichenziele (6) von PME bleiben gleich.
