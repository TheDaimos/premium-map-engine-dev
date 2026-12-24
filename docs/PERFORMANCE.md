# Leistung und Rechenbudgets · 0.6.0-dev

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

## Zeichnen (Software-WebGL)
`python3 tests/bench/render-bench.py` · leeres Kartenbild: 191 ms

| Blitze | Cluster: Datenwechsel | Cluster: Mehrzeit je Bild | Einzeln: Datenwechsel | Einzeln: Mehrzeit je Bild |
|---|---|---|---|---|
| 100 | 6.4 ms | 10 ms | 3.9 ms | 0 ms |
| 1.000 | 8.5 ms | 22.7 ms | 5 ms | 10.7 ms |
| 5.000 | 9.3 ms | 29.8 ms | 8.1 ms | 20.9 ms |
| 10.000 | 16.9 ms | 32.3 ms | 9.3 ms | 34.4 ms |
| 50.000 | 76.1 ms | 34.9 ms | 60.9 ms | 139.6 ms |

Ein Zeichenaufruf je Art und Weltkopie; keine HTML-Marker. Schwankungen im Bereich einiger Millisekunden sind Messrauschen.

## Wolken: Stufen und Budgets
| Stufe | Auflösung | Bildpuffer höchstens | Schritte / Licht | Gebiete | Rechenzeit hier |
|---|---|---|---|---|---|
| Eco | 0,3× | 180.000 Bildpunkte | 20 / 2 | 3 | 60 ms |
| Sparsam | 0,42× | 340.000 Bildpunkte | 30 / 3 | 4 | 162 ms |
| Mittel | 0,6× | 700.000 Bildpunkte | 46 / 4 | 6 | 458 ms |
| Hoch | 0,85× | 1,4 Mio. Bildpunkte | 70 / 5 | 8 | 1305 ms |
| Ultra | 1,0× | 2,6 Mio. Bildpunkte | 104 / 7 | 10 | 2675 ms |

- **Automatisch** beginnt bei „Mittel“ und regelt nach der gemessenen GPU-Zeit (Zeitabfrage; sonst Zeit bis zum Fence). Ziel ≤ 10 ms, rasch herunter, langsam hinauf, gesperrte Stufe mit wachsender Wartezeit. Kernzahl und Gerätename spielen keine Rolle.
- Während der Kamerabewegung eine Stufe sparsamer. Ergebnisbild wird wiederverwendet, solange sich nichts ändert.
- Mehrere große Gebiete teilen sich ein Budget: weniger Schritte statt mehr Rechenzeit; die kleinsten Gebiete über der Obergrenze entfallen.
- Wolkenbewegung höchstens 15 Bilder/s. Zwischen Blitzimpulsen läuft keine Schleife. Verborgener Tab, geschlossene oder weggescrollte Karte, ausgeschaltete Ebene: keine Bilder (geprüft).
- Rauschvolumen: 512 kB, einmal je Seite, im Worker berechnet (rund 190 ms; ohne Worker im Hauptthread).
- Fachinformationen (Cluster, Blitze, Warnungen, Niederschlag, Pegel) hängen von keiner Qualitätsstufe ab.
