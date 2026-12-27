# Abschlussbericht PME 0.9.0-dev „Real Weather, Performance & Integration Readiness“ · 27.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian. Kein FINAL.

## 0. So liest du diesen Bericht
1. Abschnitt 1 bis 3, dann die Bilder in Abschnitt 8.
2. Nachweis je Punkt: [ABNAHME_0.9.md](ABNAHME_0.9.md) · [Entscheidungen](../DECISIONS.md) D-28 bis D-36 · [Änderungen](../CHANGELOG.md)
3. Technik: [API](API.md) · [Adapter](ADAPTER.md) · [Einbindung](INTEGRATION.md) · [Architektur](ARCHITEKTUR.md) · [Leistung](PERFORMANCE.md) · [Höhenquellen](HOEHENQUELLEN.md)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=y01&theme=horizont> (y01 bis y12) · [Einbettungsprobe](https://thedaimos.github.io/premium-map-engine-dev/lab/einbettung.html)
5. Bericht zu 0.8.0-dev: [BERICHT_0.8.md](BERICHT_0.8.md)

**Was ist echt, was nicht?**

| Teil | Herkunft |
|---|---|
| Form der Antworten (Felder, Verträge, Regeln) | echt: Quelltext des veröffentlichten WeatherRouter 1.0.7 |
| **Alle Wetterwerte, Blitze, Warnungen, Pegel, Radarkacheln** | **erfunden**, im Bild als Simulation gekennzeichnet |
| Vergleich mit GewitterRadar (Cluster, Radarvorrang) | echt: Originalcode gegen PME gerechnet |
| Küsten, Flüsse, Grenzen, Höhen | echt (Natural Earth; Höhen DGM200 des BKG, außerhalb Deutschlands NASA SRTM30) |
| Bilder und Zeiten | dieser Stand, Software-WebGL **ohne Grafikkarte** |
| Handys, Tablets, Grafikkarten, laufende Home-Assistant-Installation | **nicht geprüft** |

## 1. Das Wichtigste
- **PME versteht die Antworten des WeatherRouter 1.0.7**: Radar, Warnungen, Blitze, Wind, Temperatur, Synoptik, Pegel, Messstellen, Zugrichtung und Zeitreihen. Vorher gab es nur eine erfundene Zwischenform.
- **Radar aus zwei Quellen** folgt derselben Regel wie GewitterRadar: 1.572.864 Bildpunkte verglichen, 0 Abweichungen.
- **Aussehen erhalten**: 22 Aufnahmen in voller Auflösung neben 0.8 gelegt. Wolken, Blitze, Licht und Wasser weichen im Mittel um höchstens 0,1 von 255 ab, eine Gefahrenlage mit neuen Emblemen um 0,3, die Alpen durch das gröbere Netz um 1,9. Cluster: 19 Fälle, 120 Schritte, 0 Abweichungen.
- **Weniger Arbeit für die Grafik**: Hauptszene mit 3D-Gelände rund 40 % schneller, Stilwechsel ohne neue Shader. Ein einzelnes Wolkenbild kostet unverändert viel.
- **Einbettung erprobt**: Shadow DOM, strenge Inhaltsrichtlinie, drei Karten zugleich, Umhängen und Abbau. In keine Anwendung eingebaut.
- **Offen bleibt das Entscheidende:** echte Daten in einer laufenden Anwendung und die Bildrate auf echten Geräten.

## 2. Abschnitte des Auftrags
| Abschnitt | Stand | Umgesetzt | Offen und Ursache |
|---|---|---|---|
| 1 Bestandsschutz | umgesetzt | 0.8.0 als Commit `4ee8028` festgehalten, Paket mit Prüfsumme nachgebaut | Versions-Tag: von hier aus gesperrt |
| 2 Leistung | umgesetzt | Bestellungen an die Grafik gezählt, sieben Einsparungen, Gerätediagnose | Messung auf Grafikhardware |
| 3 Reale Wetterdaten | umgesetzt für die veröffentlichten Verträge | zehn Adapter, Radarkacheln, Verlauf mit Lücken | keine echte Antwort gesehen; Pegelreihen ohne Abruf im Router 1.0.7; amtliche Zuordnung zu Uferlinien fehlt |
| 4 Verbleibende Funktionen | umgesetzt | Embleme, Ganglinie mit Prognose, Radarverlauf, Datenstand, Werkzeug für feinere Höhen | feinere Höhen sind vorbereitet, nicht eingebunden |
| 5 Integration | vorbereitet | Probekarte als Vorlage, Dokumentation, Umstiegsliste | Safari, iPhone, Companion-App |
| 6 Visueller Bestandsschutz | umgesetzt | zehn Zielbilder erneut neben den Aufnahmen | Christians Urteil |
| 7 Abschluss | umgesetzt | Tests, Dokumente, Galerie | gemeinsame DEV-Abnahme |

## 3. Was sich für eine Anwendung ändert
```js
const r = adapters.fromWeatherStation({ station, radiusKm, load, answers: { mosaic, warnings, gauges, … } });
adapters.applyAdapted(map, r);          // zeichnet, was da ist
statusListe.set(r.layers, r.rejected);  // sagt, was fehlt
```
Der WeatherRouter beschafft, die Anwendung bewertet, PME zeichnet. Fällt eine Quelle aus, verschwindet ihre Ebene und der Grund steht im Bild. Bis 0.8 blieb das letzte Radarbild stehen.

Vier Adapter aus 0.8 sind entfallen; die Ersatzwege stehen in [ADAPTER.md](ADAPTER.md#umstieg-von-08).

## 4. Leistung
| | 0.8.0 | 0.9.0 |
|---|---|---|
| Hauptszene mit Gelände, 1600×900, stehende Kamera | 1.776 ms | 1.002 ms |
| dieselbe, bewegte Kamera | 1.964 ms | 1.182 ms |
| Übersetzte Shader bei 12 Stilwechseln | 192 | 0 |
| Hochgeladene Daten bei 12 Stilwechseln | 64,3 MB | 29,5 MB |
| Bildschirmkopien je 10 Bilder, stehende Kamera | 10 | 1 |
| Radarbild „Weich“ aufbereiten | 189 ms | 43 ms |
| Ein Wolkenbild, Mittel | 221 ms | 222 ms |

Die Zeiten gelten nur im Vergleich untereinander. Ob ein Handy 30 Bilder je Sekunde schafft, zeigt erst die Gerätediagnose auf dem Gerät.

## 5. Gefundene und behobene Fehler
| Befund | Betraf | Folge | Behebung |
|---|---|---|---|
| Altes Radarbild blieb nach Ausfall der Quelle | 0.8 | veraltete Lage wirkte aktuell | Ebene wird entfernt, Grund genannt |
| Eine einzige langsame Messung hielt die Wolkenbewegung an | 0.8 | Wolke stand dauerhaft still | erst die zweite zählt, danach neuer Versuch |
| Neue Messwerte hinterließen Kartenbilder | 0.8 | 600 je 200 Werte | werden freigegeben |
| Netz des Geländes viermal feiner als nötig | 0.8 | unnötige Rechenzeit | passend zur Quelle |
| Radarvorrang rechnete mit Zellrändern statt Bildpunktmitten | Entwicklung 0.9 | Abweichung von GewitterRadar am Rand der Messmaske | Regel angeglichen, 0 Abweichungen |
| Fehlende DWD-Kachel sperrte auch OPERA | Entwicklung 0.9 | unnötige Lücke | OPERA ergänzt |
| Werte unter Messstellen überdeckten ihr eigenes Symbol | Entwicklung 0.9 | Beschriftung fiel weg | Abstand vergrößert |
| Isobarenzahlen verschwanden bei sofortigem Zoom nach dem Laden | Entwicklung 0.9 | zwei Zahlen fehlten; erst beim Ansehen der Galerie aufgefallen | behoben, neue Prüfung `images.py` in der CI |
| Quellenangaben der Prüfdaten nannten echte Dienste | Entwicklung 0.9 | erfundene Werte konnten echt wirken | „ERFUNDEN (Form: …)“ |

## 6. Grenzen und Schwächen
1. Keine echte Antwort und keine echte Kachel war beteiligt. Abweichungen zwischen Quelltext und Betrieb zeigt erst die Einbindung.
2. Wind, Stationsliste, Niederschlagsreihe und Blitzliste der Prüfdaten sind nachgebaut; die übrigen Antworten hat der Router selbst gerechnet oder geprüft.
3. Der Router nennt nur beim DWD eine amtliche Stufe. Andere Warnungen erscheinen als Hinweis, nicht als Fläche.
4. Gründe des Routers erscheinen im Original (`provider_disabled`); die Übersetzung gehört in die Anwendung.
5. Verbotene Worker meldet MapLibre nicht. Die Anwendung braucht eine Frist; die Probekarte zeigt wie.
6. Der eigene Code umfasst rund 400 kB unkomprimiert. Die frühere Grenze hatte Claude selbst gesetzt; Christian hat sie gestrichen (D-36).
7. Die Ersatzkarte ohne WebGL zeichnet keine Radarkacheln und sagt das.
8. In einem Prüflauf brach Chromium einmal wegen Speichermangels ab. Nicht wiederholbar, Ursache offen ([Status](../DEVELOPMENT_STATUS.md)).
9. Ältere interne Bezeichner in der öffentlichen Versionsgeschichte bleiben unverändert.

## 7. Bitte besonders prüfen
1. Am Handy: Labor → Steuerung → Gerätediagnose → Messlauf → Bericht kopieren. Welche Stufe und Bildrate stehen da?
2. Bild 1: Ist erkennbar, dass zwei Radarquellen nebeneinander stehen, ohne dass es stört?
3. Bilder 4 und 9: Versteht man sofort, was fehlt?
4. Ganglinie: Sind Messung, Gezeiten und Prognose klar getrennt?
5. Vorher/Nachher: Fällt irgendwo ein Unterschied zu 0.8 auf?
6. Höhenquelle: Das DGM200 ist nach dem Bericht eingebunden worden (`docs/HOEHENQUELLEN.md`). Die Galerie 0.9.0-dev zeigt noch die gröberen Höhen. Gefällt das feinere Gelände?

**Rückfall:** 0.8.0-dev, Commit `4ee8028`.

## 8. Bilder
Alle Bilder: [Galerie 0.9.0-dev](bilder/0.9.0-dev/GALERIE.md). Unveränderte Ansichten stehen in der [Galerie 0.8.0-dev](bilder/0.8.0-dev/GALERIE.md).

**1 · Radar aus zwei Quellen (simuliert)**  
![1 · Radar aus zwei Quellen (simuliert)](bilder/0.9.0-dev/echtdaten/01-radar-dwd-opera.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/01-radar-dwd-opera.jpg>

**2 · Dieselbe Lage präzise, Anbieterfarben**  
![2 · Dieselbe Lage präzise, Anbieterfarben](bilder/0.9.0-dev/echtdaten/02-radar-praezise.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/02-radar-praezise.jpg>

**3 · Lücke im Radarverlauf bleibt leer**  
![3 · Lücke im Radarverlauf bleibt leer](bilder/0.9.0-dev/echtdaten/03-radarverlauf-luecke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/03-radarverlauf-luecke.jpg>

**4 · Zwei von vier Warnungen darstellbar, der Rest wird genannt**  
![4 · Zwei von vier Warnungen darstellbar, der Rest wird genannt](bilder/0.9.0-dev/echtdaten/04-warnungen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/04-warnungen.jpg>

**5 · Blitze ohne gelieferten Typ**  
![5 · Blitze ohne gelieferten Typ](bilder/0.9.0-dev/echtdaten/05-blitze-ohne-typ.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/05-blitze-ohne-typ.jpg>

**6 · Pegel mit Ganglinie**  
![6 · Pegel mit Ganglinie](bilder/0.9.0-dev/echtdaten/08-pegel-ganglinie.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/08-pegel-ganglinie.jpg>

**7 · Ohne gelieferte Prognose**  
![7 · Ohne gelieferte Prognose](bilder/0.9.0-dev/echtdaten/09-pegel-ohne-prognose.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/09-pegel-ohne-prognose.jpg>

**8 · Wetterembleme**  
![8 · Wetterembleme](bilder/0.9.0-dev/echtdaten/10-wetterembleme.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/10-wetterembleme.jpg>

**9 · Teilweise verfügbare Daten**  
![9 · Teilweise verfügbare Daten](bilder/0.9.0-dev/echtdaten/12-teilweise-verfuegbar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/12-teilweise-verfuegbar.jpg>

**10 · Sechs Ebenen aus einem Aufruf**  
![10 · Sechs Ebenen aus einem Aufruf](bilder/0.9.0-dev/echtdaten/13-wetterstation.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/13-wetterstation.jpg>

**11 · Einbettungsprobe**  
![11 · Einbettungsprobe](bilder/0.9.0-dev/einbettung/01-shadow-dom-csp.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/einbettung/01-shadow-dom-csp.jpg>

**12 · Gerätediagnose**  
![12 · Gerätediagnose](bilder/0.9.0-dev/einbettung/03-geraetediagnose.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/einbettung/03-geraetediagnose.jpg>

**13 · Hauptszene 0.9**  
![13 · Hauptszene 0.9](bilder/0.9.0-dev/atmosphaere/01-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/01-hauptszene.jpg>

**14 · 0.8 neben 0.9**  
![14 · 0.8 neben 0.9](bilder/0.9.0-dev/vergleich/10-vorher-nachher-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/10-vorher-nachher-hauptszene.jpg>

**15 · Alpen 0.8 neben 0.9**  
![15 · Alpen 0.8 neben 0.9](bilder/0.9.0-dev/vergleich/17-vorher-nachher-alpen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/17-vorher-nachher-alpen.jpg>

**16 · Zielbild 01 und Umsetzung**  
![16 · Zielbild 01 und Umsetzung](bilder/0.9.0-dev/konzeptvergleich/01-atmospheric-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/01-atmospheric-engine.jpg>

**17 · Zielbild 08 und Umsetzung**  
![17 · Zielbild 08 und Umsetzung](bilder/0.9.0-dev/konzeptvergleich/08-lightning-inside-clouds.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/08-lightning-inside-clouds.jpg>

**Film · Radarverlauf mit Lücke**  
[Film ansehen](bilder/0.9.0-dev/filme/11-radarverlauf.mp4)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/filme/11-radarverlauf.mp4>
