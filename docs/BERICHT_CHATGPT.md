# Ausarbeitungsbericht für ChatGPT · PME 0.6.0-dev · 24.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für die Zweitbewertung durch ChatGPT. Nichts ist abgenommen (ACCEPTED vergibt nur Christian).

## 0. So liest du diesen Bericht
1. Diesen Text, dann die Bilder in Abschnitt 9. Vollständige Galerie mit Aufnahmedaten: [bilder/GALERIE.md](bilder/0.6.0-dev/GALERIE.md). Falls du Bilder nicht selbst laden kannst, bitte Christian, sie in den Chat zu ziehen.
2. Regeln: [AGENTS.md](../AGENTS.md) · Stand: [DEVELOPMENT_STATUS.md](../DEVELOPMENT_STATUS.md), [ROADMAP.md](../ROADMAP.md) · [DECISIONS.md](../DECISIONS.md) · [CHANGELOG.md](../CHANGELOG.md)
3. Technik: [Architektur](ARCHITEKTUR.md) · [API](API.md) · [Cluster-Parität](CLUSTER_PARITAET.md) · [Leistung](PERFORMANCE.md) · [Adapter](ADAPTER.md)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=storm> (`&theme=platin`, `&base=openfreemap`, `&quality=high`)
5. Du liest und bewertest. Geschrieben wird nur nach Christians Auftrag.

## 1. Das Wichtigste
- Die GewitterRadar-Cluster laufen auf der neuen Karte. Ein direkter Vergleich mit dem Originalmodul ergab in 120 Schritten **keine Abweichung**.
- Cluster liegen immer über Wolken und Wetterflächen; Gefahrenblitze bleiben in jeder Zoomstufe einzeln.
- Die Wolken haben Türme, Amboss, dunkle Basis und örtliches Aufleuchten.
- Deine Codebefunde sind geprüft; dabei kam ein weiterer echter Fehler zutage (Abschnitt 5).
- **Nicht bewiesen:** Bildrate, Wärme und Akku auf echten Geräten, Safari und Firefox, das Aussehen auf der OpenFreeMap-Karte (CI hat sie nur technisch geprüft).

## 2. Verlauf
| Version | Ergebnis |
|---|---|
| 0.1.0–0.4.0 | Grundlage, Stile, Labor A–J, Überarbeitung nach Christians Desktop- und Handybildern |
| 0.5.0 | erste Volumenwolken und 3D-Blitze |
| 0.6.0 | Cluster-Engine, Atmosphäre, Zeichenhierarchie, neun eigenständige Stile, GPU-Härtung, Adapter, Labor K–V |

## 3. Umsetzung je Arbeitspaket
| Paket | Umgesetzt | Offen |
|---|---|---|
| 4 Cluster | Profile, Identität, Navigation, vier Modi, helle Fassung, bis 50.000 Blitze | Sichtabnahme gegen das Original |
| 5 Atmosphäre | 8 Wolkenarten, 5 Lichtstimmungen, Vorhänge aus dem Raster | Wolkenzug aus Winddaten |
| 6 Blitze | feiner Kanal, örtliches Licht, höchstens einmal je Ereignis | |
| 7 Zeichenhierarchie | 13 feste Plätze, per Test gesperrt | |
| 8 Niederschlag | weiche Klassenkanten, auslaufender Rand, Kern in „Weich“ unverändert | echte Radarkacheln und ihre Grenzen |
| 9 Stile | Uferlinien, Gradnetz, Küstenleuchten, Himmel, eigene Paletten | OpenFreeMap ansehen |
| 10 Geografie | Staatsgrenze mit Farbband, Weltübersicht offline | Geländerelief |
| 11/12 Warnungen, Gewässer | 13 Gefahrenzeichen, Kontur nach Stufe, Auswahl, Detaildaten | echte Quellen, Pegel-Ganglinie |
| 13 Historie | vorwärts/rückwärts, abgelaufene Warnungen, deterministische Cluster | Temperatur, Fronten |
| 14 GPU | siehe Abschnitt 5 | echte Geräte |
| 15 Mobile | Karte füllt den Schirm, Steuerung als Blatt, 15 Größen | echte Geräte |
| 16 Adapter | GewitterRadar, WSP, WSP PRO, WeatherRouter (neutrale Form), PEGELONLINE | echte Antworten |

## 4. Entscheidungen zum Prüfen
- **Wiedergabe:** Live gilt die gedämpfte Identität des Originals. In der Historie folgt die Cluster-ID aus dem ältesten Blitz, damit jeder Zeitpunkt immer gleich aussieht.
- **Warnfüllung unter den Wolken, Kontur darüber:** Eine Wolke nimmt keine Warnfarbe an, die Warnung bleibt erkennbar.
- **Dichtehinweis der Einzelansicht** rechnet in Weltpixeln statt ab Bildschirmecke (bewusste Abweichung, begründet in der Paritätsdoku).
- **PEGELONLINE-Zustand „high“** ist keine Warnung und färbt keinen Fluss.

## 5. Deine Codebefunde
| Befund | Ergebnis |
|---|---|
| GL-Zustand nicht vollständig wiederhergestellt | bestätigt. MapLibre 6.6.0 verfolgt Scissor, 3D-Texturen und Pufferbindung nicht. `guard()` sichert alles; Browsertest vergleicht 27 Zustände vor und nach jedem Aufruf. |
| Cache ohne Blitzposition | bestätigt und behoben |
| Aufwand bei mehreren großen Wolken | begrenzt: Bildpuffer, Zahl der Gebiete, gemeinsames Schrittbudget |
| Aufräumen nach Shaderfehlern | bestätigt und behoben, Test mit fünf Fehlerarten |
| Dauerschleife im Blitzeffekt | bestätigt. Zwischen Impulsen nur noch ein Zeitgeber, im Test rund 7 % der Zeit aktiv |
| **Zusätzlich gefunden** | Bei jedem Stilwechsel blieben GPU-Objekte liegen, weil MapLibre `onRemove` eigener Ebenen dabei nicht aufruft. Behoben. |
| **Zusätzlich gefunden** | Nach einem Kontextverlust fehlten Wolken und Blitze dauerhaft. Die Engine baut sie jetzt selbst wieder auf. |
| **Zusätzlich gefunden** | Eine verborgene Karte zeichnete in etwa jedem vierten Fall endlos weiter: MapLibre rechnete auf 0×0 Pixel um. Die Engine beobachtet die Größe jetzt selbst; 24 Wiederholungen ohne Befund. |

## 6. Prüfungen
50 Unit-Tests, 19 Paritätsfälle, Browsertests für 15 Fenstergrößen, 22 Szenarien, 9 Stile, Cluster-Bedienung, Zeitreise, Kontextverlust, achtmaliges Öffnen und Schließen, Pausen, Touch sowie 20 visuelle Vergleiche: 0 Fehler. Alles mit Chromium und Software-WebGL.

## 7. Leistung
Clusterberechnung für 50.000 Blitze: 43 ms je Aktualisierung (Node, 2 Kerne). Wolken kosten hier zwischen 60 ms (Eco) und 2,7 s (Ultra) – **ohne Grafikkarte**, also keine Aussage über echte Geräte. Details und Budgets: [PERFORMANCE.md](PERFORMANCE.md).

## 8. Bekannte Schwächen
1. Die Wolkenoberseiten wirken aus steilem Winkel noch flächig.
2. Vorhänge sind in den meisten Blickwinkeln nur ein Schleier; deutlich werden sie erst ab etwa 60° Neigung.
3. Räumliche Blitze sind in der Übersicht klein, weil die Kartenansicht über 100 km zeigt.
4. Verwaltungsgrenzen liegen über den Wolken. Das folgt der Vorgabe, wirkt in 3D aber wie auf die Wolke gezeichnet.
5. Bei sehr vielen kleinen Clustern (Profil „Late“) überlappen sich die Bubbles wie im Original.
6. Simulierte Regenzellen sind glatter als echtes Radar.
7. Marker und Symbole außerhalb der Cluster sind vorläufig; Christians Premiumgrafiken fehlen.

## 9. Bilder
Aufgenommen mit Software-WebGL auf der Offline-Grundkarte. Alle Wetterdaten sind erfunden.

### Cluster
**Klassische Premium-Cluster, Europa, Mitternachtsblau**  
![Klassische Premium-Cluster, Europa, Mitternachtsblau](bilder/0.6.0-dev/lightning-clusters/01-klassisch-mitternacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/01-klassisch-mitternacht.jpg>

**Cluster auf Platin: dunkler Kern, Kontaktschatten**  
![Cluster auf Platin: dunkler Kern, Kontaktschatten](bilder/0.6.0-dev/lightning-clusters/02-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/02-platin.jpg>

**Cluster auf Aurora Dark**  
![Cluster auf Aurora Dark](bilder/0.6.0-dev/lightning-clusters/03-aurora-dark.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/03-aurora-dark.jpg>

**Weltweite Cluster, rund 13.000 Blitze**  
![Weltweite Cluster, rund 13.000 Blitze](bilder/0.6.0-dev/lightning-clusters/05-weltweit.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/05-weltweit.jpg>

**Lokale Gewittercluster mit drei Radien**  
![Lokale Gewittercluster mit drei Radien](bilder/0.6.0-dev/lightning-clusters/06-lokal.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/06-lokal.jpg>

**Extreme örtliche Aktivität (violett)**  
![Extreme örtliche Aktivität (violett)](bilder/0.6.0-dev/lightning-clusters/07-extreme-aktivitaet.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/07-extreme-aktivitaet.jpg>

**Aktuelle Blitze im Gefahrenradius bleiben einzeln und rot**  
![Aktuelle Blitze im Gefahrenradius bleiben einzeln und rot](bilder/0.6.0-dev/lightning-clusters/08-gefahrenblitze.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/08-gefahrenblitze.jpg>

**Cluster bei 4-facher Pixeldichte (Ausschnitt)**  
![Cluster bei 4-facher Pixeldichte (Ausschnitt)](bilder/0.6.0-dev/lightning-clusters/11-detail-4x.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/11-detail-4x.jpg>

**Einzelblitz-Ansicht: Zeitfarben und violetter Dichtehinweis**  
![Einzelblitz-Ansicht: Zeitfarben und violetter Dichtehinweis](bilder/0.6.0-dev/lightning-individual/01-einzelblitze.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-individual/01-einzelblitze.jpg>

### Atmosphäre
**Cluster, Wolken, Niederschlag und Warnung gemeinsam**  
![Cluster, Wolken, Niederschlag und Warnung gemeinsam](bilder/0.6.0-dev/atmospheric/01-kombiniert.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/atmospheric/01-kombiniert.jpg>

**Cumulonimbus mit Amboss, flacher Blick**  
![Cumulonimbus mit Amboss, flacher Blick](bilder/0.6.0-dev/atmospheric/02-gewitter-3d.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/atmospheric/02-gewitter-3d.jpg>

**Gewitterwolke in Nahansicht**  
![Gewitterwolke in Nahansicht](bilder/0.6.0-dev/atmospheric/03-gewitter-nah.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/atmospheric/03-gewitter-nah.jpg>

**Draufsicht: Wolken zurückgenommen, Radar lesbar**  
![Draufsicht: Wolken zurückgenommen, Radar lesbar](bilder/0.6.0-dev/atmospheric/04-gewitter-draufsicht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/atmospheric/04-gewitter-draufsicht.jpg>

**Nachtgewitter, Wolke leuchtet örtlich auf**  
![Nachtgewitter, Wolke leuchtet örtlich auf](bilder/0.6.0-dev/night/01-nachtgewitter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/night/01-nachtgewitter.jpg>

**Niederschlagsvorhänge unter der Front, belegt durch das Raster**  
![Niederschlagsvorhänge unter der Front, belegt durch das Raster](bilder/0.6.0-dev/precipitation/01-vorhaenge.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/precipitation/01-vorhaenge.jpg>

### Vergleiche
**Vorher/Nachher: gewitter**  
![Vorher/Nachher: gewitter](bilder/0.6.0-dev/comparison/10-vorher-nachher-gewitter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/10-vorher-nachher-gewitter.jpg>

**Vorher/Nachher: draufsicht**  
![Vorher/Nachher: draufsicht](bilder/0.6.0-dev/comparison/11-vorher-nachher-draufsicht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/11-vorher-nachher-draufsicht.jpg>

**Vorher/Nachher: mehrere-lagen**  
![Vorher/Nachher: mehrere-lagen](bilder/0.6.0-dev/comparison/12-vorher-nachher-mehrere-lagen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/12-vorher-nachher-mehrere-lagen.jpg>

**Acht Wolkenarten als grafische Profile**  
![Acht Wolkenarten als grafische Profile](bilder/0.6.0-dev/comparison/01-wolkenarten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/01-wolkenarten.jpg>

**Fünf Lichtstimmungen derselben Wolke**  
![Fünf Lichtstimmungen derselben Wolke](bilder/0.6.0-dev/comparison/02-lichtstimmungen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/02-lichtstimmungen.jpg>

**Präzise, weich und interpoliert im selben Ausschnitt**  
![Präzise, weich und interpoliert im selben Ausschnitt](bilder/0.6.0-dev/comparison/03-niederschlag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/03-niederschlag.jpg>

**Vier Darstellungsmodi derselben Lage**  
![Vier Darstellungsmodi derselben Lage](bilder/0.6.0-dev/comparison/04-modi.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/04-modi.jpg>

**Qualitätsstufen: nur die Wolke ändert sich, nie die Fachinformation**  
![Qualitätsstufen: nur die Wolke ändert sich, nie die Fachinformation](bilder/0.6.0-dev/comparison/05-qualitaet.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/05-qualitaet.jpg>

**Cluster-Auflösung Classic, Early, Balanced, Late bei gleichem Zoom**  
![Cluster-Auflösung Classic, Early, Balanced, Late bei gleichem Zoom](bilder/0.6.0-dev/comparison/06-aufloesungsprofile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/comparison/06-aufloesungsprofile.jpg>

### Warnungen und Gewässer
**Schnee, Glätte, Blitzeis, Nebel und Prognose**  
![Schnee, Glätte, Blitzeis, Nebel und Prognose](bilder/0.6.0-dev/warnings/01-winter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/warnings/01-winter.jpg>

**Komplexe Lage: sechs Informationsarten**  
![Komplexe Lage: sechs Informationsarten](bilder/0.6.0-dev/warnings/02-mehrere-gefahren.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/warnings/02-mehrere-gefahren.jpg>

**Abgelaufene Warnung in der Wiedergabe**  
![Abgelaufene Warnung in der Wiedergabe](bilder/0.6.0-dev/warnings/04-historie.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/warnings/04-historie.jpg>

**Sturmflut: bestätigte Küstenabschnitte und Pegel**  
![Sturmflut: bestätigte Küstenabschnitte und Pegel](bilder/0.6.0-dev/hydrology/01-sturmflut.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/hydrology/01-sturmflut.jpg>

**Nordsee, Ostsee, Weser und Elbe auf Meteo Light**  
![Nordsee, Ostsee, Weser und Elbe auf Meteo Light](bilder/0.6.0-dev/hydrology/03-nord-ostsee-hell.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/hydrology/03-nord-ostsee-hell.jpg>

### Geräte
**Handy hoch: Cluster**  
![Handy hoch: Cluster](bilder/0.6.0-dev/mobile/01-hoch-cluster.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/mobile/01-hoch-cluster.jpg>

**Handy hoch: kombinierte Ansicht**  
![Handy hoch: kombinierte Ansicht](bilder/0.6.0-dev/mobile/02-hoch-kombiniert.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/mobile/02-hoch-kombiniert.jpg>

**Handy quer**  
![Handy quer](bilder/0.6.0-dev/mobile/05-quer.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/mobile/05-quer.jpg>

**Tablet hoch: Winterlage**  
![Tablet hoch: Winterlage](bilder/0.6.0-dev/tablet/01-hoch.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/tablet/01-hoch.jpg>

**Vollbild ohne Bedienleisten**  
![Vollbild ohne Bedienleisten](bilder/0.6.0-dev/desktop/02-vollbild.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/desktop/02-vollbild.jpg>

### Neun Stile
**Kartenstil Platin**  
![Kartenstil Platin](bilder/0.6.0-dev/styles/01-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/01-platin.jpg>

**Kartenstil Bronze**  
![Kartenstil Bronze](bilder/0.6.0-dev/styles/02-bronze.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/02-bronze.jpg>

**Kartenstil Graphit**  
![Kartenstil Graphit](bilder/0.6.0-dev/styles/03-graphit.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/03-graphit.jpg>

**Kartenstil Mitternachtsblau**  
![Kartenstil Mitternachtsblau](bilder/0.6.0-dev/styles/04-mitternacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/04-mitternacht.jpg>

**Kartenstil Meteo Light**  
![Kartenstil Meteo Light](bilder/0.6.0-dev/styles/05-meteo-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/05-meteo-light.jpg>

**Kartenstil Meteo Dark**  
![Kartenstil Meteo Dark](bilder/0.6.0-dev/styles/06-meteo-dark.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/06-meteo-dark.jpg>

**Kartenstil Aurora Dark**  
![Kartenstil Aurora Dark](bilder/0.6.0-dev/styles/07-aurora-dark.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/07-aurora-dark.jpg>

**Kartenstil Aurora Light**  
![Kartenstil Aurora Light](bilder/0.6.0-dev/styles/08-aurora-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/08-aurora-light.jpg>

**Kartenstil Aurora Color**  
![Kartenstil Aurora Color](bilder/0.6.0-dev/styles/09-aurora-color.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/styles/09-aurora-color.jpg>

### Filme
- [Nachtgewitter, 8 Sekunden](bilder/0.6.0-dev/night/nachtgewitter.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/night/nachtgewitter.mp4>
- [Cluster über zwei Stunden](bilder/0.6.0-dev/lightning-clusters/entwicklung.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.6.0-dev/lightning-clusters/entwicklung.mp4>

## 10. Neuer Prüfauftrag an ChatGPT
Je Befund: Bildname, Ursache (falls im Code erkennbar), Vorschlag. Nach Wirkung sortiert.
1. **Wiedererkennung:** Vergleiche `lightning-clusters/01`, `05` und `07` mit den Originalbildern der GewitterRadar-Projektseite. Was fehlt oder weicht ab?
2. **Zeichenhierarchie:** Gibt es in `warnings/02` oder `mobile/02` Information, die verdeckt oder missverständlich ist?
3. **Fachliche Ehrlichkeit:** Kann ein Effekt als Messung gelesen werden – besonders Vorhänge, Blitzkanal und Nachtansicht?
4. **Atmosphäre:** Was trennt `atmospheric/02` und `03` noch von AA/AAA? Welche drei Schritte wirken bei gleichem Rechenbudget am stärksten?
5. **Stile:** Sind Platin, Bronze und Meteo Light sowie Graphit und Meteo Dark jetzt klar verschieden?
6. **Code-Review:** `src/lightning/`, `src/fx/gl.js`, `src/fx/quality.js`, `src/layers/clouds.js`, `src/core/engine.js` (Kontextverlust, Stilwechsel).
7. **Parität:** Welche Fälle fehlen in `tests/parity/cases.mjs`?
8. **Geräteprüfung:** Entwirf für Christian eine kurze Prüfliste (höchstens 15 Minuten) für Android, iPad und iPhone.
