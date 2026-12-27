# Abschlussbericht PME 0.8.0-dev „Cinematic Weather & Terrain“ · 25.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian.

## 0. So liest du diesen Bericht
1. Abschnitt 1 bis 3, dann die Bilder in Abschnitt 9 und die Filme in Abschnitt 10. Falls du Bilder nicht laden kannst, bitte Christian um die ZIP-Datei.
2. Auftrag: [design-master/PME-0.8](design-master/PME-0.8/README.md) · Nachweis je Punkt: [ABNAHME_0.8.md](ABNAHME_0.8.md) · [Entscheidungen](../DECISIONS.md) (D-23 bis D-27) · [Änderungen](../CHANGELOG.md)
3. Technik: [Architektur](ARCHITEKTUR.md) · [API](API.md) · [Leistung](PERFORMANCE.md) · [Grafikinventar](GRAFIKINVENTAR.md) · [Rechte Dritter](../THIRD_PARTY_NOTICES.md)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=x01&theme=horizont> (x01 bis x20)
5. Der Bericht zu 0.7.0-dev steht in Commit `cdde5e2`.

**Was ist echt, was nicht?**

| Teil | Herkunft |
|---|---|
| Wetter, Blitze, Warnungen, Pegel | erfunden, im Bild als Simulation gekennzeichnet |
| Küsten, Flüsse, Grenzen | echt (Natural Earth) |
| Geländehöhen | echt (NASA SRTM30, rund 900 m Rasterweite) |
| Bilder und Filme | von dieser Engine gerendert, mit Software-WebGL **ohne Grafikkarte** |
| Konzeptbilder | Zielbilder, nie Teil der Engine |
| Echte Handys, Tablets, Grafikkarten | **nicht geprüft** |

## 1. Das Wichtigste
- Wolken verändern sich langsam in sich, bleiben aber am Ort. Daten und Flächen sind nach 30 Sekunden bitgleich.
- Blitze leuchten in, zwischen und unter Wolken. Die Art kommt nur aus der Quelle; ohne Angabe gibt es höchstens diffuses Leuchten.
- Himmel, Wolke, Regen, Gelände und Wasser teilen sich eine Lichtquelle.
- Das Gelände stammt aus echten Höhen. Norddeutschland bleibt flach.
- Die GewitterRadar-Cluster rechnen unverändert: 19 Fälle, 120 Schritte, 0 Abweichungen.
- **Preis:** Ein Wolkenbild kostet ohne Grafikkarte gemessen 1,6- bis 2,1-mal so viel wie in 0.7 ([Zahlen](PERFORMANCE.md)). Ob 30 Bilder/s auf dem Handy erreicht werden, ist offen.

## 2. Ausgangslage 0.7 gegen die Zielbilder
| Zielbild | Schwäche in 0.7 | Stand 0.8 |
|---|---|---|
| 01 Atmosphäre | gleichartige Quellungen, fast schwarzer Sockel | verschmolzene Formen verschiedener Größe, dunkle Basis mit Zeichnung |
| 02 Synoptik | Himmel und Karte ohne Verbindung | gemeinsamer Horizont; Fachzeichen unverändert |
| 03 Zeitreise | Licht passte nicht zur gezeigten Zeit | Licht und Wolkenform folgen der betrachteten Zeit |
| 04 Niederschlag | bunt leuchtende Vorhänge | Vorhang silbergrau, Radarfarben nur am Boden |
| 05 Profile | Profile bei Bewegung starr | alle zehn bewegen sich verschieden, Schichtwolken ruhiger |
| 06 Ansichten | keine Schalter für Effekte | Schalterblock; Classic bleibt ohne Effekte |
| 07 Küste | flacher Boden, stumpfes Meer | Wasserglanz, in der Gefahrenlage gedämpft |
| 08 Blitze | Licht vor der Wolke | Licht im Volumen, Kanäle teils verdeckt |
| 09 Gelände | Schummerung statt Form, harter Horizont | echtes 3D-Gelände, Dunst. Das Zielbild zeigt mehr Bodendetail, als 900-m-Höhen und Natural Earth hergeben |
| 10 Bewegung | Verschieben einer starren Form | Binnenbewegung mit festen Ankern |

## 3. Arbeitspakete
| Paket | Stand | Umgesetzt | Offen und Ursache |
|---|---|---|---|
| AP1 Ausgangslage | umgesetzt | Tests, Bilder und Zeiten von 0.7 festgehalten | |
| AP2 Wolkenform | umgesetzt | neue Dichtehülle, Streuung, vier sichtbare Überarbeitungen | |
| AP3 Wolkenbewegung | umgesetzt | drei Verfahren gemessen, Aus/Sanft/Lebendig | flüssiger Eindruck auf echten Geräten |
| AP4 Blitze | umgesetzt | vier Arten, Verdeckung im Volumen, ein weicher Impuls | keine angebundene Quelle mit Blitztyp |
| AP5 Licht | umgesetzt | ein Zustand für alle Ebenen, Sonnenstand aus gelieferter Zeit | |
| AP6 Regenvorhang | umgesetzt | ungleichmäßige Fallstreifen, einzeln abschaltbar | echte Radarkacheln |
| AP7 Gelände | umgesetzt | MapLibre-Terrain, Pflicht zur Quellenangabe, flacher Rückfall | Höhenquelle für den Betrieb |
| AP8 Wasser | umgesetzt | Glanz nur auf Wasser der Grundkarte | Ansicht mit OpenFreeMap |
| AP9 Zeitreise, Ansichten | umgesetzt | alle Neuheiten kombinierbar, Rücksprung wiederholbar | echte Historie |
| AP10 Grafik, Bedienung | umgesetzt | Windsymbol 6× statt 3,1×; Bewegung reduzieren wird beachtet | |
| AP11 Leistung | teilweise | Messreihe, Dauerläufe 15 und 30 Minuten | Messung auf Grafikhardware |
| AP12 Galerie | umgesetzt | zehn Konzeptvergleiche, zehn Filme | |
| AP13 Abschluss | umgesetzt | Matrix, Bericht, Paket, CI | gemeinsame DEV-Abnahme |

## 4. Wolkenbewegung: drei Verfahren
Gleiche Wolke, Kamera, Auflösung und Schrittzahl; Software-WebGL. Änderung = mittlerer Farbunterschied (0–255) des ganzen Bildes.

| Verfahren | Zeit je Bild | Zusatz | Änderung nach 30 s | größter Schritt zwischen zwei Bildern (0,125 s) |
|---|---|---|---|---|
| A: nur Shader-Rauschen | 232 ms | – | 3,26 | 0,07 |
| B: zwei vorgerechnete Körper überblendet | 245 ms | 333 ms je Zwischenkörper | 2,48 | 0,21 |
| C: **feste Loben + Feinbewegung (gewählt)** | 223 ms | – | 1,91 | 0,04 |

Gewählt ist C: 37 feste Loben je Wolke auf dem Prozessor, dazu feine Bewegung auf der Grafikseite. A verformt alles gleichmäßig und wirkt wie unter Wasser. B zeigt beim Überblenden doppelte Kanten, braucht laufend neue Körper und ändert sich am stärksten von Bild zu Bild. C bleibt am ruhigsten, ohne Zwischenkörper.

## 5. Gefundene und behobene Fehler
| Befund | Folge | Behebung |
|---|---|---|
| Viele eigene Ebenen zwischen Kartenebenen | bei 3D-Gelände rund 1,1 GB Grafikspeicher, Absturz des Browsers | Ebenen gebündelt, Zwischenbilder begrenzt: rund 520 MB (0.7: rund 450 MB) |
| Kontextverlust bei 3D-Gelände (im Dauerlauf entdeckt) | Ausnahme beim Zeichnen, danach laufend Grafikfehler | Zustand sauber verworfen; Bild danach gleich, 0 Fehler |
| Verzögert aufleuchtende Blitze nach Pause oder verborgener Karte | mehrere Impulse auf einmal | verpasste Impulse entfallen, die Blitze bleiben gezählt |
| Grobe Schritte am Wolkenrand | feine Rillen auf steilen Flanken (Mittel, Hoch) | dreimal feinere Schritte nur dort, dafür weniger im Inneren |
| Flacher Blick durch große Wolken | ein Keil des Körpers fehlte | volle Tiefe wird durchmessen, eigene Prüfung |
| Dünner Schirm | dunkle Punkte am Rand | faserige Bereiche ohne Rücksprung |
| Regenvorhang zu durchsichtig | bei Tag kaum zu sehen | dichter und heller, Radarfarben bleiben am Boden |
| Kanäle in Segmenten gezeichnet | Perlenkette | Überlagerung nach Höchstwert |
| Kanal in der Wolke fast unsichtbar | nur ein heller Fleck | schwächere Verdeckung, mehr Licht am Kanal |
| Quellenzeile zu lang | überlappte auf dem Handy die Legende | gekürzt, Leiste darüber |
| Einige Höhenquellen im Netz mit eingeschränkten Rechten | ungeeignet für ein öffentliches Repository | verworfen, NASA SRTM30 verwendet |

## 6. Grenzen und Schwächen
1. Bildrate, Wärme, Akku und Grafikspeicher auf echten Geräten sind unbekannt. „Automatisch“ regelt herunter oder hält die Bewegung an.
2. Höhen mit 900 m Rasterweite: Täler und Grate wirken weich, einzelne Gipfel sind zu niedrig (Zugspitze 2465 statt 2962 m).
3. Höhenkacheln gibt es nur für Europa. Der Betrieb braucht eine eigene, lizenzierte Quelle.
4. Gelände, Wolken und Bewegung zusammen sind die teuerste Kombination.
5. Radien liegen auf Standorthöhe und schmiegen sich nicht an jeden Hang.
6. Sehr nah bleibt die Oberfläche der Wolke gleichmäßiger gekörnt als eine echte.
7. Der eigene Code belegt rund 396 von 400 kB. Das Budget blieb unverändert; weitere Funktionen brauchen zuerst Aufräumarbeit.
8. Firefox und WebKit laufen nur in der CI unter Linux. Das ersetzt kein Safari auf iPhone oder iPad.
9. In der öffentlichen Versionsgeschichte stehen weiterhin ältere interne Bezeichner. Sie wurden wie vorgegeben nicht umgeschrieben.

## 7. Einbindung und Rückfall
PME ist nirgends eingebaut; das verlangt einen eigenen Auftrag ([INTEGRATION.md](INTEGRATION.md)). Alle neuen Effekte lassen sich einzeln abschalten; Classic startet ohne sie. **Rückfall:** 0.7.0-dev, Commit `cdde5e2`. Prüfsummen aller Paketdateien stehen im Manifest von `scripts/build.py` und im CI-Artefakt.

## 8. Bitte besonders prüfen
1. Film 01: Lebt die Wolke, ohne zu pulsieren? Ist „Sanft“ zu ruhig?
2. Film 03: Wirken die Blitze wie in den Wolken oder davor?
3. Zielbild 09: Was fehlt dir am meisten?
4. Bleiben Warnungen in „Gefahrenlage“ das Erste, was man sieht?
5. Ist erkennbar, was Darstellung und was Messung ist?

## 9. Bilder
Links in den Konzepttafeln steht das Zielbild; es ist kein Prüfbeleg. Alles Weitere: [Galerie](bilder/0.8.0-dev/GALERIE.md).

**Hauptszene**  
![Hauptszene](bilder/0.8.0-dev/atmosphaere/01-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/atmosphaere/01-hauptszene.jpg>

**Zielbild 08 und Umsetzung**  
![Zielbild 08 und Umsetzung](bilder/0.8.0-dev/konzeptvergleich/08-lightning-inside-clouds.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/konzeptvergleich/08-lightning-inside-clouds.jpg>

**Zielbild 09 und Umsetzung**  
![Zielbild 09 und Umsetzung](bilder/0.8.0-dev/konzeptvergleich/09-cinematic-terrain-and-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/konzeptvergleich/09-cinematic-terrain-and-light.jpg>

**Zielbild 10 und Umsetzung**  
![Zielbild 10 und Umsetzung](bilder/0.8.0-dev/konzeptvergleich/10-organic-cloud-motion.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/konzeptvergleich/10-organic-cloud-motion.jpg>

**Zielbild 01 und Umsetzung**  
![Zielbild 01 und Umsetzung](bilder/0.8.0-dev/konzeptvergleich/01-atmospheric-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/konzeptvergleich/01-atmospheric-engine.jpg>

**0.7 und 0.8: Hauptszene**  
![0.7 und 0.8: Hauptszene](bilder/0.8.0-dev/vergleich/10-vorher-nachher-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/10-vorher-nachher-hauptszene.jpg>

**0.7 und 0.8: Nacht (ohne gelieferten Typ jetzt kein Kanal mehr)**  
![0.7 und 0.8: Nacht (ohne gelieferten Typ jetzt kein Kanal mehr)](bilder/0.8.0-dev/vergleich/13-vorher-nachher-nachtblitz.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/13-vorher-nachher-nachtblitz.jpg>

**Vier Überarbeitungen**  
![Vier Überarbeitungen](bilder/0.8.0-dev/vergleich/21-ueberarbeitungen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/21-ueberarbeitungen.jpg>

**Drei Bewegungsverfahren**  
![Drei Bewegungsverfahren](bilder/0.8.0-dev/vergleich/20-bewegungsverfahren.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/20-bewegungsverfahren.jpg>

**Dieselbe Wolke nach 0, 10, 20, 30 Sekunden**  
![Dieselbe Wolke nach 0, 10, 20, 30 Sekunden](bilder/0.8.0-dev/vergleich/08-bewegung-0-30s.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/08-bewegung-0-30s.jpg>

**Vier Blitzarten**  
![Vier Blitzarten](bilder/0.8.0-dev/vergleich/09-blitzarten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/09-blitzarten.jpg>

**Derselbe Kanal aus vier Winkeln**  
![Derselbe Kanal aus vier Winkeln](bilder/0.8.0-dev/vergleich/30-kanal-vier-winkel.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/30-kanal-vier-winkel.jpg>

**Küste im Abendlicht**  
![Küste im Abendlicht](bilder/0.8.0-dev/gelaende/01-kueste-abend.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/gelaende/01-kueste-abend.jpg>

**Alpen aus echten Höhen**  
![Alpen aus echten Höhen](bilder/0.8.0-dev/gelaende/02-alpen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/gelaende/02-alpen.jpg>

**Norddeutschland bleibt flach**  
![Norddeutschland bleibt flach](bilder/0.8.0-dev/gelaende/04-norddeutschland-flach.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/gelaende/04-norddeutschland-flach.jpg>

**Wasserglanz**  
![Wasserglanz](bilder/0.8.0-dev/wasser/01-abendglanz.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/wasser/01-abendglanz.jpg>

**Sturmflut mit amtlicher Grundlage (simuliert)**  
![Sturmflut mit amtlicher Grundlage (simuliert)](bilder/0.8.0-dev/wasser/02-sturmflut.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/wasser/02-sturmflut.jpg>

**Regenvorhang und Radar getrennt**  
![Regenvorhang und Radar getrennt](bilder/0.8.0-dev/niederschlag/04-vorhang-und-radar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/niederschlag/04-vorhang-und-radar.jpg>

**Zehn Profile**  
![Zehn Profile](bilder/0.8.0-dev/vergleich/01-profile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/01-profile.jpg>

**Sechs Lichtstimmungen**  
![Sechs Lichtstimmungen](bilder/0.8.0-dev/vergleich/02-licht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/02-licht.jpg>

**Horizont bei fünf Neigungen**  
![Horizont bei fünf Neigungen](bilder/0.8.0-dev/vergleich/32-horizont.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/vergleich/32-horizont.jpg>

**Zeitreise**  
![Zeitreise](bilder/0.8.0-dev/zeitreise/01-zeitleiste.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/zeitreise/01-zeitleiste.jpg>

**Gefahrenlage: alles zugleich**  
![Gefahrenlage: alles zugleich](bilder/0.8.0-dev/gefahren/02-alles.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/gefahren/02-alles.jpg>

**Classic, unverändert**  
![Classic, unverändert](bilder/0.8.0-dev/ansichten/01-classic.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/ansichten/01-classic.jpg>

**Ansichtsfamilie auf dem Handy**  
![Ansichtsfamilie auf dem Handy](bilder/0.8.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg>

## 10. Filme
- [Wolke in normalem Tempo, 36 s](bilder/0.8.0-dev/filme/01-wolke-normaltempo.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/01-wolke-normaltempo.mp4>
- [Dieselbe Wolke im Zeitraffer](bilder/0.8.0-dev/filme/02-wolke-zeitraffer.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/02-wolke-zeitraffer.mp4>
- [Vier Blitzarten](bilder/0.8.0-dev/filme/03-blitzarten.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/03-blitzarten.mp4>
- [Nachtgewitter](bilder/0.8.0-dev/filme/04-nachtgewitter.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/04-nachtgewitter.mp4>
- [Küstenflug](bilder/0.8.0-dev/filme/05-kuestenflug.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/05-kuestenflug.mp4>
- [Zeitreise vor und zurück](bilder/0.8.0-dev/filme/06-zeitreise.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/06-zeitreise.mp4>
- [Niederschlag und Regenvorhang](bilder/0.8.0-dev/filme/07-niederschlag.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/07-niederschlag.mp4>
- [Desktop zu Handy](bilder/0.8.0-dev/filme/08-desktop-handy.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/08-desktop-handy.mp4>
- [Alpenflug](bilder/0.8.0-dev/filme/09-alpenflug.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/09-alpenflug.mp4>
- [Tageslauf](bilder/0.8.0-dev/filme/10-tageslauf.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.8.0-dev/filme/10-tageslauf.mp4>
