# PME-01 · Automatische Prüfung von 0.11.10-dev (31.12.2026)

Stand: `PME-0.11.xx` @ `9cba835a` (Engine 0.10.7-dev) mit Weather Station Premium 3.9.10 DEV (`WSP-3.9.xx` @ `daa3eda2`).
Ausgeführt von Claude in einer Linux-Testumgebung mit Software-Grafik. Kein Zugriff auf HA DEV oder Geräte. Code nicht geändert.

## Ergebnisse (selbst ausgeführt)

| Prüfung | Ergebnis |
|---|---|
| Syntaxprüfung, Plattform-Vektoren, Auslieferung, Paket zum Quellstand | in Ordnung |
| Unit / Plattform / Parität | 141 / 34 / 19 grün, 0 Fehler |
| Integrationstests Home Assistant (`tests/ha`, pytest) | 80 grün |
| Gesamttest `tests/ha/wsp.py` (PME + Wetterstation im echten HA) | 63 Punkte OK, 0 Fehler |
| Browser: engine, visual, nextgen, refine, real, embed, plattform | grün |
| Browser: cinematic, images | grün im zweiten Lauf (erster Lauf an zu kurzem Zeitlimit abgebrochen) |
| Browser: smoke | 1 Fehler, siehe B-1 |
| Browser: celestial | 1 Fehler, siehe B-2 |

Nachgestellt im Gesamttest: WeatherRouter (erfundene Werte); Grundkarte: OpenFreeMap.
Nicht ausgeführt: `tests/ha/live.py`, `gesten.py`, `dra.py`, Aktualisierungslauf `wsp.py --von`, `engines.py`, Benchmarks.

## Zwischenabschluss
- PME 0.11.10 und WSP 3.9.10 sind im geprüften Umfang kompatibel (63 Integrationsprüfpunkte).
- Keine neue Regression durch 0.11.10 in den geprüften Bereichen nachgewiesen.
- **Das ist keine abgeschlossene Performanceoptimierung und keine Geräte- oder Betreiberabnahme.** Beides ist offen.

## Bekannte Befunde (nicht durch 0.11.10 entstanden)

Vorbereitung für beide: Repository-Wurzel, Python mit Playwright (Chromium). Sie werden erst mit Prioritätsentscheidung bearbeitet.

**B-1 · „Layer bereits vorhanden: precip“ beim Szenarienwechsel im Labor (sporadisch)**
1. `python3 -m http.server 8080`, `lab/index.html?still=1&quality=eco` öffnen, Fenster etwa 1000 × 640.
2. Im Szenario-Menü nacheinander `w19`, `w20`, `x02` wählen, je rund 1,5 s warten; mehrfach wiederholen.
3. Erwartet: keine Fehlermeldung. Beobachtet: gelegentlich obiger Fehler in der Konsole.

Gezielt (8 Durchläufe, automatisiert): 0.11.9 und 0.11.10 je 1 Fehler, beim Wechsel auf `w20`.
In `python3 tests/browser/smoke.py` erschien er bei `x02`: 0.11.10 in allen Läufen, 0.11.9 im einzigen Lauf nicht. Ursache nicht untersucht.

**B-2 · SKY9-08 „Sterne und Sternbilder einzeln abschaltbar“**
1. `python3 tests/browser/celestial.py` ausführen (Szenario `z12`, Blick 60°, Neigung 84°).
2. Die Prüfung zählt helle Bildpunkte: alles an > nur Sterne > aus.
3. Beobachtet in 0.11.9 und 0.11.10: 1750 > 1398 > 1399 (letzter Vergleich verfehlt).

Ursache nicht untersucht; ein Einfluss der Software-Grafik ist möglich, aber nicht belegt.

## Leistungskennzahlen

Messumgebung: 2 Kerne (Cortex-A78), **keine Grafikkarte**. Aussagen über echte Geräte sind daraus nicht möglich.

**Am 31.12.2026 gemessen (0.11.10)**

`node tests/bench/cluster-bench.mjs`, Median aus 9, alle Stufen vollständig:

| Blitze | Aktualisierung | Zoomwechsel |
|---|---|---|
| 1.000 | 7,6 ms | 8,8 ms |
| 10.000 | 14,1 ms | 40,8 ms |
| 50.000 | 52,7 ms | 95,5 ms |

`python3 tests/bench/soak.py 5` (Szenario x14, Eco, 480 × 420):
- JS-Speicher nach Aufräumen an fünf Messpunkten: 131, 125, 127, 127, 147 MB. Fünf Minuten reichen nicht, um ein Speicherleck auszuschließen.
- Kartenbilder in 4 s: in Bewegung 8, Karte verborgen 0, Bewegung und Blitze aus 0. Keine Skriptfehler.

**Stand je Thema**

| Thema | Mit vorhandenen Mitteln belegbar | Fehlt |
|---|---|---|
| Frame-Zeiten | Gerätediagnose im Labor („Messlauf 10 s“: Bilder/s, Bildabstand, Rechenzeit je Bild); ältere Vergleichswerte in `docs/PERFORMANCE.md` (Software) | Messlauf auf echten Geräten, je Szene und Stufe |
| Speicherentwicklung | `soak.py` (oben) | Langer Dauerlauf, echte Geräte, tatsächlich belegter Grafikspeicher (im Browser nicht messbar) |
| CPU-lastig | `cluster-bench.mjs` (oben) | Prozessorlast auf Geräten (im Browser nicht messbar) |
| GPU-lastig | `ressourcen.py` zählt Bestellungen an der Grafikschnittstelle (Stand 0.9) | Aktueller Lauf; Auslastung, Temperatur, Strom |
| Doppelte Rasterarbeit | `docs/LEISTUNG_0.10.5.md` (gemeinsamer Kachelvorrat); GR 4.14.54 lädt laut Projektdoku nicht mehr doppelt | Nachmessung mit 0.10.7 und zwei Anwendungen auf einem Gerät |
| Automatische Qualitätsstufen | Unit-Tests der Regellogik (`tests/unit/atmosphere.test.mjs`), in den 141 grünen enthalten | Welche Stufe echte Geräte wählen und ob sie stabil bleibt |

## Offen für PME-01
- Sichtprüfung auf VM109 und echten Geräten; Abnahme durch den Betreiber.
- Leistungsabnahme: Messlauf auf Android, iPad und Desktop; Diagnosebericht speichern.
- `docs/ABNAHMEANLEITUNG_VM109.md` nennt noch Zweig `PME-0.10.xx`, 0.10.2-dev und Wetterstation 3.9.0.
