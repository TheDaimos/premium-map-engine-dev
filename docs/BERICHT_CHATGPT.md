# Abschlussbericht PME 0.7.0-dev „Next Generation“ · 25.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian.

## 0. So liest du diesen Bericht
1. Abschnitt 1 und 2, dann die Bilder in Abschnitt 8. Vollständig: [Galerie](bilder/0.7.0-dev/GALERIE.md). Falls du Bilder nicht laden kannst, bitte Christian um die ZIP-Datei.
2. Auftrag: [design-master/PME-0.7](design-master/PME-0.7/README.md) · Nachweis je Punkt: [ABNAHME_0.7.md](ABNAHME_0.7.md) · [Entscheidungen](../DECISIONS.md) · [Änderungen](../CHANGELOG.md)
3. Technik: [Architektur](ARCHITEKTUR.md) · [API](API.md) · [Adapter](ADAPTER.md) · [Leistung](PERFORMANCE.md) · [Grafikinventar](GRAFIKINVENTAR.md)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=w01&theme=horizont> (w01 bis w20)
5. Der Bericht zu 0.6.0-dev steht in Commit `486181a`.

## 1. Das Wichtigste
- Die Wolken sind neu gebaut: plastische Körper mit Turm, Amboss, dunkler Basis, Selbstschatten, Bodenschatten und Fallstreifen, lesbar aus jeder Richtung.
- Synoptik, Zeitreise und die sechs Ansichten sind neu und laufen auf **einer** Karte.
- Die GewitterRadar-Cluster rechnen unverändert: 19 Fälle, 120 Schritte, 0 Abweichungen. Im Vergleichsbild zeigen 0.6 und 0.7 dieselben 38 beziehungsweise 53 Cluster.
- **Nicht nachgewiesen:** Bildrate, Wärme und Akku auf echten Geräten, Safari auf iPhone und iPad, echte Wetterdaten. Alle Wetterdaten sind erfunden, gerendert ohne Grafikkarte.

## 2. Arbeitspakete
| Paket | Stand | Umgesetzt | Offen und Ursache |
|---|---|---|---|
| 1 Atmosphäre | umgesetzt | 10 Profile, 6 Lichtstimmungen, 4 Technikvarianten verglichen, 4 sichtbare Überarbeitungen | Bildrate auf Geräten |
| 2 Synoptik | umgesetzt | Isobaren, Zentren, 4 Fronttypen, neutrale Linie ohne Zugseite, Fiedern, Pfeile, Temperatur | keine produktive Datenquelle |
| 3 Zeitreise | umgesetzt | Messung/Analyse/Prognose getrennt, Läufe, Kenntnisstand, Lücken, Vorschaubilder, Zugbahnen | gespeicherte echte Bilder |
| 4 Atmosphäre + Zeitreise | umgesetzt | gleiche Wolke über alle Zeitschritte, keine Blitze doppelt | |
| 5 Niederschlag | teilweise | drei Darstellungen, Originalwert-Abfrage, Kacheln ohne Naht | echte Radarkacheln nicht verfügbar |
| 6 Ansichtsfamilie | umgesetzt | Classic, Storm 3D, Radar, Synoptik, Gefahrenlage, Zeitreise | |
| 7 Gefahren und Küste | umgesetzt | Warnungen, Abschnitte mit amtlicher Grundlage, Gewitter, Winter, Pegel gemeinsam | echte DWD-, BSH- und Landesdaten |
| 8 Geräteansichten | umgesetzt | 15 Fenstergrößen, Leisten außerhalb der Karte, Details daneben | echte Touch-Geräte |
| 9 Härtung | teilweise | siehe Abschnitt 4 | Messung auf Grafikhardware |
| 10 Adapter | umgesetzt | `synopticToLayer`, `CONSUMER_PROFILES`, neutrale Router-Form | Probe mit echten Antworten |
| 11 Doku, Tests, Bilder | umgesetzt | Matrix, Galerie, 8 Filme, Vergleiche | |

## 3. Weg zur Wolke
Verglichen bei gleicher Kamera: Rauschfeld (0.6), Körper als 2D-Scheiben, glattes Volumen, Volumen mit Feinstruktur. Nur das letzte zeigt eine glaubwürdige Oberfläche; die Scheiben dienen jetzt der Ersatzkarte.

Danach vier sichtbare Überarbeitungen (Bild unten): 1. feines „Popcorn“ ohne Großform → 2. größere Quellungen, Amboss mit dem Turm verbunden → 3. gemeinsame dunkle Unterseite, Relief, Himmel → 4. Fallstreifen, Dunst, wärmeres Seitenlicht.

## 4. Gefundene und behobene Fehler
| Befund | Folge | Behebung |
|---|---|---|
| Blitzgedächtnis hing an der Ebene | nach einem Stilwechsel leuchtete derselbe Blitz erneut | Gedächtnis je Karte, begrenzt auf 20.000 |
| Gelieferte Entfernung ohne Bezug | nach Ortswechsel falsche Radienzuordnung | Neuberechnung, sobald der Bezugsort abweicht |
| Warnung mit kaputter Fläche | verschwand still | Ereignis `rejected` mit Grund |
| Neuester Modelllauf ohne passendes Bild | ältere Prognose blieb unsichtbar | es gilt der neueste Lauf vor dem gezeigten Zeitpunkt |
| Sehstrahlen trafen nach dem Überspringen leeren Raums gleichzeitig auf | feine Maserung auf Wolken in Nahansicht | Schrittraster bleibt versetzt |
| Abgebrochene Zeitvorschau | Hilfskarte lebte bis zu 8 s weiter | sofortiger Abbau |

## 5. Grenzen und Schwächen
1. Bildrate auf echten Geräten unbekannt; ein Bild kostet in den meisten Stufen mehr als in 0.6 ([Zahlen](PERFORMANCE.md)).
2. Gegenüber den Zielbildern fehlen Geländekörper, Wellen und Lichtreflexe auf dem Meer; die Schummerung ist flach und nur für den Überblick scharf genug.
3. Von schräg oben verdeckt eine große Wolke ihren eigenen Vorhang; deutlich wird er ab etwa 60° Neigung.
4. Viele dicht stehende Cluster überlappen sich weiterhin wie im Original.
5. Live-Cluster werden wie im Original gedämpft nachgeführt, sind nach einem Zeitsprung also einige Bildpunkte versetzt. Die Wiedergabe ist exakt wiederholbar.
6. MapLibre selbst lässt bei jedem Stilwechsel einige kleine GPU-Objekte liegen ([Dauerlauf](PERFORMANCE.md#dauerlauf)); PME-eigene Objekte wachsen nicht.
7. Die Fronten und das Tief im Labor sind konstruiert, keine echte Wetterlage.
8. Firefox 155 und WebKit 26.6 zeichnen Wolken, Cluster und Synoptik auf dem CI-Rechner unter Linux. Das ersetzt keine Prüfung mit Safari auf iPhone, iPad oder Mac.

## 6. Was eine Anwendung später einbindet
```js
import { createPremiumMap, createFallbackMap, hasWebGL2, createViewBar, createTimeBar, CONSUMER_PROFILES, adapters } from './pme/src/index.js';
```
Dazu `vendor/maplibre/` und `src/pme.css`. **Classic bleibt geschützt:** GewitterRadar startet mit `classic`; dieses Profil schaltet Wolken, Effekte und angehobene Cluster aus, braucht keine neue Datenquelle, und die Clusterregeln sind durch den Paritätstest gesperrt. PME ist nirgends eingebaut; das verlangt einen eigenen Auftrag. Fehlende produktive Daten: [ADAPTER.md](ADAPTER.md#fehlende-produktive-daten).

**Rückfall:** 0.6.0-dev, Commit `486181a`. Die Prüfsummen aller Paketdateien stehen im Manifest von `scripts/build.py` und im CI-Artefakt.

## 7. Bitte besonders prüfen
1. Wirkt die Gewitterwolke wie im Zielbild 01, und was fehlt dir am meisten?
2. Stimmen Frontsymbole, Windfiedern und Isobaren fachlich?
3. Ist Classic wirklich unverändert?
4. Lenken die Wolken in „Gefahrenlage“ von Warnungen ab?
5. Sind Messung, Prognose und Lücke in der Zeitleiste sofort zu unterscheiden?

## 8. Bilder
Links in den Konzepttafeln steht das Zielbild; es ist kein Prüfbeleg.

**Zielbild 01 und Umsetzung**  
![Zielbild 01 und Umsetzung](bilder/0.7.0-dev/konzeptvergleich/01-atmospheric-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/konzeptvergleich/01-atmospheric-engine.jpg>

**Hauptszene**  
![Hauptszene](bilder/0.7.0-dev/atmosphaere/01-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/atmosphaere/01-hauptszene.jpg>

**Hauptszene im Ausschnitt des Zielbilds**  
![Hauptszene im Ausschnitt des Zielbilds](bilder/0.7.0-dev/atmosphaere/09-bildausschnitt-zielbild.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/atmosphaere/09-bildausschnitt-zielbild.jpg>

**Nahansicht**  
![Nahansicht](bilder/0.7.0-dev/atmosphaere/03-nah.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/atmosphaere/03-nah.jpg>

**Nachtblitz**  
![Nachtblitz](bilder/0.7.0-dev/atmosphaere/07-nachtblitz.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/atmosphaere/07-nachtblitz.jpg>

**0.6 und 0.7: Gewitter**  
![0.6 und 0.7: Gewitter](bilder/0.7.0-dev/vergleich/10-vorher-nachher-gewitter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/10-vorher-nachher-gewitter.jpg>

**0.6 und 0.7: Nacht**  
![0.6 und 0.7: Nacht](bilder/0.7.0-dev/vergleich/12-vorher-nachher-nacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/12-vorher-nachher-nacht.jpg>

**Technikvarianten**  
![Technikvarianten](bilder/0.7.0-dev/vergleich/20-technikvarianten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/20-technikvarianten.jpg>

**Vier Überarbeitungen**  
![Vier Überarbeitungen](bilder/0.7.0-dev/vergleich/21-ueberarbeitungen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/21-ueberarbeitungen.jpg>

**Zehn Profile**  
![Zehn Profile](bilder/0.7.0-dev/vergleich/01-profile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/01-profile.jpg>

**Sechs Lichtstimmungen**  
![Sechs Lichtstimmungen](bilder/0.7.0-dev/vergleich/02-licht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/02-licht.jpg>

**Vier Neigungen**  
![Vier Neigungen](bilder/0.7.0-dev/vergleich/03-neigung.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/03-neigung.jpg>

**Synoptik auf Platin**  
![Synoptik auf Platin](bilder/0.7.0-dev/synoptik/02-tief-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/synoptik/02-tief-platin.jpg>

**Synoptik bei Nacht**  
![Synoptik bei Nacht](bilder/0.7.0-dev/synoptik/01-tief-nacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/synoptik/01-tief-nacht.jpg>

**Fronttypen**  
![Fronttypen](bilder/0.7.0-dev/synoptik/04-fronttypen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/synoptik/04-fronttypen.jpg>

**Zeitreise**  
![Zeitreise](bilder/0.7.0-dev/zeitreise/01-zeitleiste.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/zeitreise/01-zeitleiste.jpg>

**Niederschlag dreifach**  
![Niederschlag dreifach](bilder/0.7.0-dev/vergleich/05-niederschlag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/vergleich/05-niederschlag.jpg>

**Küste bei Nacht**  
![Küste bei Nacht](bilder/0.7.0-dev/gefahren/01-kueste-nacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/gefahren/01-kueste-nacht.jpg>

**Ansichtsfamilie auf dem Handy**  
![Ansichtsfamilie auf dem Handy](bilder/0.7.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg>

## 9. Filme
- [Kamerafahrt](bilder/0.7.0-dev/filme/01-kamerafahrt.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/01-kamerafahrt.mp4>
- [Tageslauf](bilder/0.7.0-dev/filme/02-tageslauf.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/02-tageslauf.mp4>
- [Nachtblitz](bilder/0.7.0-dev/filme/03-nachtblitz.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/03-nachtblitz.mp4>
- [Zeitreise vor und zurück](bilder/0.7.0-dev/filme/04-zeitreise.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/04-zeitreise.mp4>
- [Radarmodi](bilder/0.7.0-dev/filme/05-radarmodi.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/05-radarmodi.mp4>
- [Sechs Ansichten](bilder/0.7.0-dev/filme/06-ansichten.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/06-ansichten.mp4>
- [Durchzug eines Tiefs](bilder/0.7.0-dev/filme/07-synoptik.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/07-synoptik.mp4>
- [Desktop zu Handy](bilder/0.7.0-dev/filme/08-desktop-handy.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.7.0-dev/filme/08-desktop-handy.mp4>
