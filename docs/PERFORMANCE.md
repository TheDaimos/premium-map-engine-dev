# Leistung und Rechenbudgets · 0.7.0-dev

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
`python3 tests/bench/render-bench.py`, beide Versionen am selben Tag auf demselben Rechner. Leeres Kartenbild: 0.6.0 195 ms, 0.7.0 226 ms (Geländeschummerung).

| Blitze | Cluster: Datenwechsel | Cluster: Mehrzeit je Bild | Einzeln: Datenwechsel | Einzeln: Mehrzeit je Bild |
|---|---|---|---|---|
| 100 | 5,9 ms | 13 ms | 4,0 ms | 3 ms |
| 1.000 | 6,4 ms | 15 ms | 6,3 ms | 0 ms |
| 5.000 | 8,7 ms | 24 ms | 8,4 ms | 14 ms |
| 10.000 | 10,4 ms | 24 ms | 15,6 ms | 22 ms |
| 50.000 | 60,2 ms | 19 ms | 57,2 ms | 119 ms |

Schwankungen im Bereich einiger Millisekunden sind Messrauschen.

## Wolken: Stufen und Budgets
| Stufe | Auflösung (CSS) | Bildpuffer höchstens | Schritte | Volumen | Verfeinerung | Zeit je Bild hier | 0.6.0 | je Mio. Bildpunkte 0.7 / 0.6 |
|---|---|---|---|---|---|---|---|---|
| Eco | 0,4× | 200.000 | 30 | 80 | 4 Bilder | 127 ms | 58 ms | 1,1 s / 0,9 s |
| Sparsam | 0,55× | 400.000 | 42 | 96 | 6 | 308 ms | 160 ms | 1,4 s / 1,3 s |
| Mittel | 0,8× | 850.000 | 64 | 112 | 8 | 834 ms | 470 ms | 1,8 s / 1,8 s |
| Hoch | 1,1× | 1,8 Mio. | 92 | 128 | 10 | 1714 ms | 1320 ms | 2,4 s / 2,6 s |
| Ultra | 1,75× | 4,2 Mio. | 132 | 144 | 14 | 2051 ms | 2590 ms | 2,9 s / 3,7 s |

**Ehrliche Einordnung:** In Eco bis Hoch kostet ein Bild mehr als in 0.6, weil jede Stufe mehr Bildpunkte rechnet. Je Bildpunkt ist der Aufwand gleich oder kleiner. Die Ziele (Handy 30, Desktop 60 Bilder/s, Effekte höchstens 10 ms) sind **nicht nachgewiesen**; dafür braucht es echte Grafikhardware.

- **Automatisch** beginnt bei „Mittel“ und regelt nach der gemessenen GPU-Zeit (Zeitabfrage; sonst Zeit bis zum Fence). Ziel ≤ 10 ms, rasch herunter, langsam hinauf. Kernzahl und Gerätename spielen keine Rolle.
- Während der Kamerabewegung eine Stufe sparsamer, ohne Verfeinerung. Ruhende Wolken ohne Animation: nach der Verfeinerung kein Rechnen mehr (geprüft).
- Wolkenkörper: einmal je Kennung, Profil und Licht im Worker, hier 30–460 ms und 0,7–4,8 MB je Volumen; Vorrat höchstens 24.
- Mehrere große Gebiete teilen sich ein Schrittbudget; die kleinsten Gebiete über der Obergrenze entfallen.
- Wolkenbewegung höchstens 15 Bilder/s. Verborgener Tab, geschlossene oder weggescrollte Karte, ausgeschaltete Ebene: keine Bilder (geprüft).
- Vorschaubilder der Zeitleiste: eine Hilfskarte, höchstens sechs Bilder, danach abgebaut.
- Fachinformationen hängen von keiner Qualitätsstufe ab.

## Dauerlauf
`python3 tests/bench/soak.py 15`: 15 Minuten durchgehende Wiedergabe mit Wolken, Blitzen, Zugbahn, 15 Stil- und 10 Ansichtswechseln, 480×420, Eco.
- Skriptspeicher 103–110 MB ohne ansteigenden Verlauf, keine Fehler, im anschließenden Leerlauf 0 Bilder in 4 Sekunden.
- Reine Wiedergabe: Zahl der GPU-Objekte bleibt über acht Durchläufe exakt gleich.
- **Stilwechsel:** je Wechsel bleiben etwa vier kleine Puffer, bis zu vier Vertexlisten und eine Textur für Strichmuster liegen. Das geschieht auch in einer nackten MapLibre-Karte ohne PME und wird erst mit `destroy()` frei. Eigene PME-Objekte wachsen nicht. Für die übliche Nutzung unerheblich; wer Stile im Sekundentakt wechselt, sollte die Karte gelegentlich neu anlegen.
