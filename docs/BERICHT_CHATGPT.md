# Ausarbeitungsbericht für ChatGPT · PME 0.5.0-dev · 24.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für eine Zweitbewertung durch ChatGPT. Nichts ist abgenommen (ACCEPTED vergibt nur Christian).

## 0. So liest du diesen Bericht
1. Diesen Text, dann die Bilder in Abschnitt 8. Jedes Bild hat einen direkten Link; falls du Bilder nicht selbst laden kannst, bitte Christian, sie in den Chat zu ziehen.
2. Regeln: [AGENTS.md](../AGENTS.md). Stand: [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md), [ROADMAP.md](../ROADMAP.md), [DECISIONS.md](../DECISIONS.md), [CHANGELOG.md](../CHANGELOG.md).
3. Code: <https://github.com/TheDaimos/premium-map-engine-dev> · Labor: <https://thedaimos.github.io/premium-map-engine-dev/> (`?scenario=storm&base=openfreemap&theme=platin`)
4. Du liest und bewertest. Geschrieben wird nur nach Christians Auftrag.

## 1. Auftrag
Premium Map Engine ist eine gemeinsame Karten- und Wetterdarstellung für Weather Station Premium (WSP) und GewitterRadar, als reine Frontend-Bibliothek auf MapLibre GL JS 6.6.0.

Verbindlich: keine zusätzliche Home-Assistant-Integration, kein Add-on, kein Hintergrunddienst, kein CDN-Zwang, keine Provider-Abrufe, keine erfundenen Warnungen, Simulation dauerhaft gekennzeichnet, nichts Privates ins öffentliche Repo. Christians Anspruch an die Darstellung: mindestens „AA bis AAA“.

Rollen: WeatherRouter beschafft Daten, die Anwendung bewertet, PME zeichnet.

## 2. Verlauf
| Version | Anlass | Ergebnis |
|---|---|---|
| 0.1.0 | Masterauftrag | Core, Renderervertrag, neun Stile, zwei Grundkarten, alle Layertypen als erste Fassung, Labor mit Szenarien A–J, Tests, CI, Pages |
| 0.2.0 | Christians Sichtprüfung am Desktop | Rangfolge, beschriftete Warnflächen, gezeichnete Symbole, Datenhinweise, Zeitskala, geglätteter Niederschlag |
| 0.3.0 | Handybilder (Android) | mehr Kartenfläche, Namen und Ringzahlen als kollidierende Symbole, zoomabhängige Größen |
| 0.4.0 | Handybilder mit OpenFreeMap | Ortsnamen weichen Fachsymbolen, Straßen unter dem Niederschlag, Pegel verdeckt den Standort nicht |
| 0.5.0 | Wunsch nach AA/AAA | Volumenwolken, 3D-Blitze, natürlicherer Simulationsregen, überarbeitete Oberfläche |

## 3. Aufbau
```
Anwendung → src/adapters → src/core → src/layers + src/styles + src/fx → MapLibre (injiziert)
```
| Teil | Inhalt |
|---|---|
| `src/core` | Vertrag (`contract.js`), Engine, Layer-Manager mit Slots, Zeitmaschine, Geodäsie |
| `src/layers` | Niederschlag, Warnflächen, Gewässerabschnitte, Pegel, Blitze, Messpunkte, Zugrichtung, Windpfeile und -strömung, Wolken, Standort/Ringe, Ortsnamen |
| `src/styles` | neun Themen, Stilerzeugung für `openfreemap` und `offline` (Natural Earth) |
| `src/fx` | 3D-Rauschen, WebGL-Helfer, Blitzeffekt, Kopplung Blitz→Wolke |
| `lab` | Prüfoberfläche und Szenarien (alle Werte erfunden) |

Schnittstelle: [API.md](API.md). Zeichenreihenfolge: [ARCHITEKTUR.md](ARCHITEKTUR.md). Einbindung später: [INTEGRATION.md](INTEGRATION.md), [ADAPTER.md](ADAPTER.md).

## 4. Darstellungstechnik
### Niederschlag
Drei Modi: `precise` (Rohraster), `soft` (weicher Saum, Kern unverändert, per Test gesperrt), `smooth` (zwischen Zellmitten interpoliert, gleiche Abdeckung; Laborstandard). Fehlende Abdeckung (`null`) wird schraffiert und mit „Keine Daten“ beschriftet. Unter Warnflächen tritt der Regen zurück.

### Volumenwolken (`layers/clouds.js`)
- Raymarching je Wolkengebiet in einem eigenen, verkleinerten Bildpuffer; nur der betroffene Bildausschnitt wird gerechnet, unveränderte Bilder werden wiederverwendet.
- Dichte: Perlin-Worley-Grundform, Worley-Randauflösung, eigene Höhe je Säule (Türme), Amboss beim Stil `storm`.
- Licht: kurzer Marsch zur Sonne (Selbstschatten), Vorwärtsstreuung, Bodenschatten.
- Stufen `low/medium/high`: Auflösung 0,4/0,6/0,9×, Blickschritte 28/44/72, Lichtschritte 3/4/6. `auto` wählt nach Gerät und schaltet bei Ruckeln zurück. Bewegung höchstens 15 Bilder/s.
- In der Draufsicht und beim Hineinzoomen zurückgenommen, damit Daten lesbar bleiben.
- Höhe und Form sind Gestaltung; Höhenangaben in den Daten werden abgelehnt.

### 3D-Blitze (`fx/bolt.js`)
Nur an gelieferten Einschlägen, die höchstens 10 Minuten alt sind und im Bildausschnitt liegen. Verzweigte Bahn aus reproduzierbarem Zufall, Bodenschein, Aufleuchten der Wolke. Höchstens zwei Lichtimpulse je 2,4 s; aus bei „Bewegung reduzieren“. Die flachen Symbole (gelb frisch, blau älter, rot Gefahr laut Anwendung) bleiben die Information.

### Weitere Ebenen
Warnflächen: Originalgeometrie, Farbe = Stufe, Muster = Gefahrenart (erst beim Antippen), angekündigt = gestrichelt. Gewässerlinien nur mit amtlicher Grundlage (`basis`), Prognose gestrichelt. Keine Flächen aus Einzelmesswerten.

## 5. Prüfungen
- `node --test tests/unit/*.test.mjs`: 23/23, darunter fachliche Sperren.
- `python3 tests/browser/smoke.py`: 8 Fenstergrößen, 10 Szenarien, 9 Stilwechsel, Antippen, Zeitverlauf, Vergleich, Abbau, nachgestelltes Handy: 0 Fehler. CI auf GitHub erfolgreich.
- Alles mit **Software-WebGL ohne Grafikkarte**. Nicht geprüft: Bildrate, Akku, Wärme, echte Touch-Bedienung, iPad.
- Christian hat bis 0.3.0 auf Android geprüft; 0.4.0 und 0.5.0 sind dort noch nicht bestätigt.

## 6. Bekannte Schwächen
1. Niederschlagsränder zeigen noch Treppenstufen, vor allem an schwachen Außenkanten.
2. Nah herangezoomt wirken die Wolken flach und weich; unter der roten Warnfüllung rötlich.
3. Geneigt verdecken Wolken den Niederschlag darunter teilweise; flache Symbole liegen über den Wolken, ohne Tiefenbezug.
4. Leichtes Korn durch die Schrittstreuung in kleinen Stufen.
5. Helle Stile: Grenzen, Küsten und Flächen kontrastarm.
6. Winterwetter und „Mehrere Lagen“ sind auf dem Handy dicht; Warnbeschriftungen können durch Kollision entfallen oder am Rand abgeschnitten sein.
7. Simulierte Küstenabschnitte (Natural Earth) liegen nah herangezoomt sichtbar neben der OpenStreetMap-Küste.
8. Die Bilder unten zeigen nur die Offline-Grundkarte; OpenFreeMap ist in der Entwicklungsumgebung gesperrt.
9. Schreibweise, Symbole und Marker sind vorläufig; Christians Original-Premiumgrafiken sind nicht übernommen.

## 7. Offen
Echtes Radar (DWD/OPERA-Kacheln) und WeatherRouter-Adapter; GewitterRadar-Funktionen (drei Radien, Eye-Hub, Aura-Bänder, Kompass, zweistufiges Blitzziel); Temperatur, Isobaren, Fronten; Pegel-Detailansicht und Historie; Modelllauf/Unsicherheit; Tastaturauswahl; Leistungsmessung; Shadow DOM und Grafikpaket; Lizenz D-06 bestätigen.

## 8. Bilder
Aus dem Labor, Stand 0.5.0-dev, Software-Rendering. Blitzbilder sind in einem festen Moment angehalten.

### Gewitter
**3D-Ansicht, Desktop**  
![3D-Ansicht, Desktop](bilder/01-gewitter-3d-desktop.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/01-gewitter-3d-desktop.jpg>

**Nahansicht**  
![Nahansicht](bilder/02-gewitter-nah-desktop.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/02-gewitter-nah-desktop.jpg>

**Draufsicht**  
![Draufsicht](bilder/03-gewitter-draufsicht-desktop.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/03-gewitter-draufsicht-desktop.jpg>

**3D-Ansicht, Handyformat**  
![3D-Ansicht, Handyformat](bilder/04-gewitter-3d-handy.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/04-gewitter-3d-handy.jpg>

### Szenarien A–J
**Übersicht aller Szenarien**  
![Übersicht aller Szenarien](bilder/00-uebersicht-szenarien.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/00-uebersicht-szenarien.jpg>

**A Ruhige Wetterlage**  
![A Ruhige Wetterlage](bilder/10-a-ruhig.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/10-a-ruhig.jpg>

**B Niederschlag nähert sich**  
![B Niederschlag nähert sich](bilder/11-b-niederschlag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/11-b-niederschlag.jpg>

**C Winterwetter**  
![C Winterwetter](bilder/12-c-winter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/12-c-winter.jpg>

**D Gewitter (Startansicht)**  
![D Gewitter (Startansicht)](bilder/13-d-gewitter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/13-d-gewitter.jpg>

**E Sturm**  
![E Sturm](bilder/14-e-sturm.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/14-e-sturm.jpg>

**F Sturmflut**  
![F Sturmflut](bilder/15-f-sturmflut.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/15-f-sturmflut.jpg>

**G Flusshochwasser**  
![G Flusshochwasser](bilder/16-g-hochwasser.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/16-g-hochwasser.jpg>

**H Mehrere Lagen**  
![H Mehrere Lagen](bilder/17-h-mehrere-lagen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/17-h-mehrere-lagen.jpg>

**I Historie**  
![I Historie](bilder/18-i-historie.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/18-i-historie.jpg>

**J Datenlücken**  
![J Datenlücken](bilder/19-j-datenluecken.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/19-j-datenluecken.jpg>

### Handy und Bedienung
**Handy: Niederschlag**  
![Handy: Niederschlag](bilder/20-handy-niederschlag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/20-handy-niederschlag.jpg>

**Handy: mehrere Lagen**  
![Handy: mehrere Lagen](bilder/21-handy-mehrere-lagen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/21-handy-mehrere-lagen.jpg>

**Handy: Datenlücken**  
![Handy: Datenlücken](bilder/22-handy-datenluecken.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/22-handy-datenluecken.jpg>

**Handy: weit herausgezoomt**  
![Handy: weit herausgezoomt](bilder/23-handy-winter-weit.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/23-handy-winter-weit.jpg>

**Angetippte Warnfläche**  
![Angetippte Warnfläche](bilder/24-warnflaeche-angetippt.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/24-warnflaeche-angetippt.jpg>

**Stilvergleich**  
![Stilvergleich](bilder/25-stilvergleich.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/25-stilvergleich.jpg>

### Neun Kartenstile (Szenario H)
**Platin**  
![Platin](bilder/30-stil-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-platin.jpg>

**Bronze**  
![Bronze](bilder/30-stil-bronze.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-bronze.jpg>

**Graphit**  
![Graphit](bilder/30-stil-graphit.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-graphit.jpg>

**Mitternachtsblau**  
![Mitternachtsblau](bilder/30-stil-mitternacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-mitternacht.jpg>

**Meteo Light**  
![Meteo Light](bilder/30-stil-meteo-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-meteo-light.jpg>

**Meteo Dark**  
![Meteo Dark](bilder/30-stil-meteo-dark.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-meteo-dark.jpg>

**Aurora Dark**  
![Aurora Dark](bilder/30-stil-aurora-dark.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-aurora-dark.jpg>

**Aurora Light**  
![Aurora Light](bilder/30-stil-aurora-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-aurora-light.jpg>

**Aurora Color**  
![Aurora Color](bilder/30-stil-aurora-color.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/30-stil-aurora-color.jpg>

## 9. Prüfauftrag an ChatGPT
Bitte bewerte kritisch und konkret, je Befund mit Bildname, Ursache (falls aus dem Code erkennbar) und Vorschlag, sortiert nach Wirkung:
1. Wie weit ist die Darstellung von AA/AAA entfernt? Was sind die fünf wirksamsten Schritte?
2. Lesbarkeit und Rangfolge: Wo verdeckt Grafik wichtige Information, besonders auf dem Handy?
3. Wolken, Blitze, Niederschlag: Was wirkt künstlich? Welche Verfahren wären besser bei gleichem Rechenbudget?
4. Die neun Stile: Welche sind unterscheidbar und tragfähig, welche nicht?
5. Fachliche Ehrlichkeit: Kann eine Darstellung als Messung oder Warnung missverstanden werden?
6. Code-Review von `src/fx/` und `src/layers/clouds.js` (GL-Zustand, Speicher, Leistung, Kontextverlust).
7. Welche Funktionen aus Abschnitt 7 zuerst?
