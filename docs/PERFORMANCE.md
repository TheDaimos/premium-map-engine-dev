# Leistung und Rechenbudgets · 0.9.2-dev

**Messumgebung:** Cloud-Rechner, 2 Kerne, **keine Grafikkarte** (Software-WebGL, llvmpipe), Chromium per Playwright, 1100×750. Die Zeichenzeiten taugen nur zum Vergleich untereinander. Auf echten Geräten liegt keine Messung vor; Christian hat 0.9.0 auf seinem Android-Smartphone als vollständig flüssig beurteilt (Sichtprüfung, ohne Messwerte).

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

## 0.8 gegen 0.9: was sich zählen lässt
`python3 tests/bench/ressourcen.py 0.8.0=<Arbeitskopie> 0.9.0=.` zählt, was die Karte bei der Grafikschnittstelle bestellt. Diese Zahlen hängen nicht von der Grafikkarte ab. Rohwerte: [`ressourcen.json`](../tests/bench/ressourcen.json).

| Szene „Gewitter“, 640×480, Eco | 0.8.0 | 0.9.0 |
|---|---|---|
| Übersetzte Shader bei 12 Stilwechseln | 192 | **0** |
| Hochgeladene Daten bei 12 Stilwechseln | 64,3 MB | **29,5 MB** |
| Bildschirmkopien für 10 Bilder bei stehender Kamera | 10 | **1** |
| Zurückgebliebene Kartenbilder nach 200 neuen Messwerten | 600 | **0** |
| Bestellter Grafikspeicher (berechnet) | 84,8 MB | 85,9 MB |
| Zusätzliche Objekte nach 12 Stilwechseln | 36 Texturen, 48 Puffer | gleich |

Die übrigen Objekte je Stilwechsel stammen von MapLibre: Eine Karte ohne PME zeigt denselben Zuwachs. Erst `destroy()` gibt sie frei.

**Radarbild aufbereiten** (980×980 Bildpunkte, Node 22): Präzise 41 → 18 ms, Weich 189 → 43 ms, Interpoliert rund 301 → 128 ms. Der Kern ist Bildpunkt für Bildpunkt gleich, der Saum weicht höchstens um 6 von 255 Deckkraftstufen ab.

**Kantenglättung:** Ab doppelter Pixeldichte ist sie aus. Bei 390×700 Punkten und 3-facher Dichte spart das rechnerisch rund 59 MB (vier statt einer Probe zu je 8 Byte für Farbe und Tiefe). Berechnet, nicht gemessen.

## 0.8 gegen 0.9: Zeichenzeiten
`python3 tests/bench/vergleich.py <0.8-Arbeitskopie>`, Software-WebGL, Median aus 14 Wolken- oder 11 Kartenbildern. Rohwerte: [`vergleich.json`](../tests/bench/vergleich.json); 0.7 gegen 0.8: [`vergleich-0.8.json`](../tests/bench/vergleich-0.8.json).

| | 0.8.0 | 0.9.0 |
|---|---|---|
| Wolkenbild Eco, 1 / 4 / 12 Wolken | 38 / 48 / 92 ms | 38 / 49 / 93 ms |
| Wolkenbild Mittel, 1 / 4 / 12 Wolken | 221 / 282 / 600 ms | 222 / 280 / 598 ms |
| Wolkenbild Hoch, 1 Wolke | 442 ms | 443 ms |
| Leere Karte ohne Wasserglanz | 194 ms | 204 ms |
| Leere Karte mit Wasserglanz | 232 ms | 211 ms |
| Dazu Gelände in 3D | 580 ms | **324 ms** |
| Hauptszene X01 mit Gelände, 1600×900, Eco: stehend / bewegt | 1.776 / 1.964 ms | **1.002 / 1.182 ms** |

**Gelände:** Ein Kartenbild der Hauptszene zeichnete 1,62 Mio. Dreiecke, viermal so fein wie nötig. Bei Höhen bis Stufe 7 nutzt die Karte jetzt ein Netz mit 64 statt 128 Teilungen: 0,42 Mio. Dreiecke. Bildvergleich im Hochgebirge: mittlerer Unterschied unter 2,2 von 255, im Harz 0,1, an der Küste 0. Feinere Höhen ab Stufe 8 behalten das volle Netz.

**Ehrliche Einordnung:** Ein einzelnes Wolkenbild kostet unverändert viel. Der Wolkenshader blieb absichtlich gleich, damit die Wolken gleich aussehen. Ein Versuch, den Nahschatten seltener zu rechnen, brachte 0 bis 2 % und wurde verworfen. Gespart wird dort, wo Arbeit doppelt oder unnötig fein anfiel: Gelände, Wasser, Stilwechsel, Beschriftungen, Radarbilder, Blitzlicht auf unbeteiligten Wolken. Die Ziele (Handy 30, Desktop 60 Bilder/s) sind weiter **nicht nachgewiesen**.

**Bewegung** (480×360, Eco): 5,9 Schritte je Sekunde bei 17 ms je Wolkenbild; angehalten 0 Bilder in 3 Sekunden.

## 0.9.0 gegen 0.9.1: bewegte Kamera und Blitze
`python3 tests/bench/bewegt.py <0.9.0-Arbeitskopie>`, Szene X20, 900×600, Software-WebGL, je zwei Läufe, Median aus 14 Bildern. Rohwerte: [`bewegt.json`](../tests/bench/bewegt.json).

| Kartenbild bei bewegter Kamera | 0.9.0 | 0.9.1 |
|---|---|---|
| Eco | 249 / 248 ms | 247 / 248 ms |
| Sparsam | 294 / 293 ms | 301 / 296 ms |
| Mittel | 297 / 301 ms | 306 / 315 ms |
| Hoch | 405 / 410 ms | 453 / 445 ms |

„Hoch“ kostet in Bewegung rund 10 % mehr, weil die Lichtproben gleich bleiben. Vorher wurde die Wolke beim Anfassen merklich heller oder dunkler. „Automatisch“ wählt „Hoch“ nur mit deutlicher Reserve.

**Wolkenruhe** (reine Wolkenszene 640×400, Bewegtbild gegen das ruhende Bild derselben Kamera, Drehung):

| | 0.9.0 | 0.9.1 |
|---|---|---|
| Abweichung Mittel (von 255) | 3,4 | 2,2 |
| Abweichung Hoch | 5,4 | 2,2 |
| erhaltene Feinzeichnung Mittel / Hoch | 63 / 65 % | 80 / 85 % |
| erstes Bild einer Bewegung, Mittel | 3,3 | 1,2 |

**Stehende Karte, langsam bewegte Wolke** (420×300, Änderung der Feinzeichnung von Bild zu Bild; „echt“ ist die tatsächliche Bewegung zwischen fertig verfeinerten Bildern):

| | bis 27.12. mittags | jetzt | echt |
|---|---|---|---|
| Mittel | 0,65 | 0,24 | 0,26 |
| Abweichung vom Standbild, Mittel | 1,1 | 1,7 | |

**Zusatzbilder durch atmosphärische Blitze** in 40 s bei stehender Wolke, Eco, auf diesem langsamen Rechner: keine 0, gering 32, mäßig 45, hoch 60, sehr hoch 84. Auf schneller Hardware entstehen je Impuls mehr Bilder, weil er dann flüssiger gezeichnet wird.

**Grafikspeicher** (berechnet): bei bewegter Kamera zwei weitere Bilder in Wolkenauflösung und eine Tiefe, bei Blitzen zwei halbe. Handy 390×700, Stufe Mittel: rund 4 MB.

## Himmel (0.9.2)
Gerechnet wird der Sternstand nur bei neuer Zeit oder neuem Ort. Gezeichnet wird er nur, wenn Himmel im Bild ist (ab etwa 72 Grad Neigung). Funkeln löst höchstens neun Kartenbilder je Sekunde aus, in Stufe „Eco“ vier; während einer Sternschnuppe läuft die Karte bis rund zwei Sekunden mit voller Bildrate. In „Gefahrenlage“, bei „Bewegung reduzieren“ und bei verborgener Karte entfällt das. **Akku, Wärme und Bildrate auf echten Geräten sind nicht gemessen.**

## Messen auf dem eigenen Gerät
Labor → Steuerung → **Gerätediagnose** → „Messlauf starten“, danach „Bericht kopieren“. Der Bericht nennt Bildrate, Bildabstand, Rechenzeit, Stufe, bestellten Grafikspeicher, Grafikeinheit und Browser, aber keinen Standort.

| Wert | Herkunft |
|---|---|
| Bildrate, Bildabstand, Rechenzeit je Karten- und Wolkenbild | gemessen |
| Bestellter Grafikspeicher, Texturen, Shader | berechnet aus den Aufrufen der Karte |
| Prozessorkerne, Gerätespeicher, JavaScript-Speicher, Grafikeinheit | Angabe des Browsers, je nach Browser gerundet oder nicht vorhanden |
| Prozessorlast, Auslastung der Grafikeinheit, belegter Grafikspeicher, Temperatur, Stromverbrauch | **nicht messbar**, steht so in der Anzeige |

## Regeln
- **Automatisch** beginnt bei „Mittel“ und regelt nach der gemessenen GPU-Zeit (Zeitabfrage; sonst Zeit bis zum Fence). Ziel ≤ 10 ms, rasch herunter, langsam hinauf. Kernzahl und Gerätename spielen keine Rolle.
- Die gefundene Stufe gilt je Karte und übersteht Stilwechsel und Kontextverlust.
- Radarkacheln: höchstens 96 Originalkacheln je Ebene im Vorrat; beim Wechsel der Zeit werden laufende Abrufe abgebrochen.
- Während der Kamerabewegung rechnet das Rohbild eine Stufe sparsamer, das gezeigte Bild behält die volle Auflösung. Liegen Wolke (unter 4,5 ms) und Kartenbild (unter 11 ms) klar im Budget, bleibt auch die Stufe; ab 7 ms sinkt sie noch in derselben Bewegung. Ruhende Wolken ohne Animation: nach der Verfeinerung kein Rechnen mehr (geprüft).
- Wolkenkörper: einmal je Kennung, Profil und Licht im Worker, hier 30–460 ms und 0,7–4,8 MB je Volumen; Vorrat höchstens 24.
- Mehrere große Gebiete teilen sich ein Schrittbudget; die kleinsten Gebiete über der Obergrenze entfallen.
- Wolkenbewegung höchstens 15 Schritte/s und höchstens ein Viertel der Zeit; teure Kartenbilder verlangsamen sie bis auf knapp zwei Schritte/s. Verborgener Tab, geschlossene oder weggescrollte Karte, ausgeschaltete Ebene: keine Bilder (geprüft).
- Vorschaubilder der Zeitleiste: eine Hilfskarte, höchstens sechs Bilder, danach abgebaut.
- Blitzlicht wird je Ereignis höchstens dreimal in halber Auflösung gerechnet und danach nur gedimmt.
- Atmosphärische Blitze: ohne Aktivität kein Bild und kein Zeitgeber mit Zeichenarbeit; auf Eco und Sparsam oder bei teuren Kartenbildern größere Abstände.
- Fachinformationen hängen von keiner Qualitätsstufe ab.

## Dauerlauf
`python3 tests/bench/soak.py 15 <Szenario>`: Bewegung, Blitze, Gelände und Wiedergabe im Minutenwechsel, dazu Stil- und Ansichtswechsel und ein Kontextverlust; 480×420, Eco.

| 15 Minuten | X14 Gewitter-Zeitreise | Y10 Radar, Warnungen, Pegel |
|---|---|---|
| Skriptspeicher in gleicher Lage (Minute 11 und 13) | 154,5 und 155,2 MB | 132 und 127,6 MB |
| Bilder in 4 s: bewegt / verborgen / Effekte aus | 10 / 0 / 0 | 6 / 0 / 0 |
| Fehler | 0 | 0 |

- Beide Läufe liefen gleichzeitig auf zwei Kernen. Danach änderten sich nur die Ruheregel der Wolkenbewegung und das Geländenetz.
- Programme (16 und 10) bleiben nach dem Kontextverlust gleich. Texturen und Puffer schwanken mit Ansicht und Gelände. Kleine Reste je Stilwechsel hinterlässt MapLibre auch ohne PME; sie werden mit `destroy()` frei.
- Der 30-Minuten-Lauf stammt aus 0.8 (142–156 MB, 0 Fehler) und wurde nicht wiederholt.
- 0.9.1: 6 Minuten Szenario Z07 mit allen neuen Effekten: 106 bis 127 MB, kein Anwachsen in gleicher Lage, 0 Bilder bei verborgener Karte und bei ausgeschalteten Effekten, 0 Fehler. Ein langer Lauf wurde nicht wiederholt.
