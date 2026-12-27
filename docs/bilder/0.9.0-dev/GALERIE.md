# Bildgalerie 0.9.0-dev

Alle Aufnahmen stammen aus dem Labor dieses Repositorys und zeigen **Simulation**: erfundene Wetterdaten, Warnungen und Pegel. Grundkarte: Offline (Natural Earth), Höhen: NASA SRTM30; beide echt. Gerendert mit **Software-WebGL ohne Grafikkarte**. Neu erzeugen: `python3 scripts/gallery.py`.

Aufgenommen wurden neue Funktionen, die Vorlagen der zehn Zielbilder und Vergleiche mit 0.8. Kartenstile, weitere Geräte und Filme zu Wolken und Blitzen sind unverändert: [Galerie 0.8.0-dev](../0.8.0-dev/GALERIE.md).

## Übersichtsbögen

Alle Bilder auf wenigen Bögen, zum schnellen Weitergeben:

- [00-echtdaten-einbettung.jpg](uebersicht/00-echtdaten-einbettung.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/00-echtdaten-einbettung.jpg>
- [01-atmosphaere.jpg](uebersicht/01-atmosphaere.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/01-atmosphaere.jpg>
- [02-blitze-gelaende-wasser.jpg](uebersicht/02-blitze-gelaende-wasser.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/02-blitze-gelaende-wasser.jpg>
- [03-synoptik-zeitreise.jpg](uebersicht/03-synoptik-zeitreise.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/03-synoptik-zeitreise.jpg>
- [04-niederschlag-ansichten-gefahren.jpg](uebersicht/04-niederschlag-ansichten-gefahren.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/04-niederschlag-ansichten-gefahren.jpg>
- [05-geraete.jpg](uebersicht/05-geraete.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/05-geraete.jpg>
- [06-vergleiche.jpg](uebersicht/06-vergleiche.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/06-vergleiche.jpg>
- [08-konzeptvergleich.jpg](uebersicht/08-konzeptvergleich.jpg) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/uebersicht/08-konzeptvergleich.jpg>

## Antworten im Format des WeatherRouter (Werte erfunden)

**Radar aus zwei Quellen: DWD hat Vorrang, OPERA ergänzt nur, wo der DWD nicht misst**  
Version 0.9.0-dev · Szenario Y01 · Radar: DWD vor OPERA · Stil horizont · 1920×1080 · DPR 1  
![Radar aus zwei Quellen: DWD hat Vorrang, OPERA ergänzt nur, wo der DWD nicht misst](echtdaten/01-radar-dwd-opera.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/01-radar-dwd-opera.jpg>

**Dieselbe Lage präzise: Originalfarben der Anbieter, keine Glättung**  
Version 0.9.0-dev · Szenario Y01 · Radar: DWD vor OPERA · Stil platin · 1440×860 · DPR 1  
![Dieselbe Lage präzise: Originalfarben der Anbieter, keine Glättung](echtdaten/02-radar-praezise.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/02-radar-praezise.jpg>

**Radarverlauf: In der Lücke bleibt die Karte leer**  
Version 0.9.0-dev · Szenario Y02 · Radarverlauf mit Lücke · Stil horizont · 1440×860 · DPR 1  
![Radarverlauf: In der Lücke bleibt die Karte leer](echtdaten/03-radarverlauf-luecke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/03-radarverlauf-luecke.jpg>

**Amtliche Warnungen: zwei von vier Meldungen gezeichnet, fehlende Fläche und Stufe genannt**  
Version 0.9.0-dev · Szenario Y03 · Amtliche Warnungen · Stil horizont · 1440×860 · DPR 1  
![Amtliche Warnungen: zwei von vier Meldungen gezeichnet, fehlende Fläche und Stufe genannt](echtdaten/04-warnungen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/04-warnungen.jpg>

**Blitze aus der Ereignisliste: Quelle nennt keinen Typ, daher nur diffuses Leuchten**  
Version 0.9.0-dev · Szenario Y04 · Blitze aus der Ereignisliste · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Blitze aus der Ereignisliste: Quelle nennt keinen Typ, daher nur diffuses Leuchten](echtdaten/05-blitze-ohne-typ.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/05-blitze-ohne-typ.jpg>

**Modellfelder für Wind und Temperatur, fehlender Knoten bleibt leer**  
Version 0.9.0-dev · Szenario Y05 · Wind- und Temperaturfeld · Stil horizont · 1440×860 · DPR 1  
![Modellfelder für Wind und Temperatur, fehlender Knoten bleibt leer](echtdaten/06-wind-temperatur.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/06-wind-temperatur.jpg>

**Isobaren, Druckzentren und Fronten aus drei getrennten Antworten**  
Version 0.9.0-dev · Szenario Y06 · Synoptik in drei Antworten · Stil platin · 1440×860 · DPR 1  
![Isobaren, Druckzentren und Fronten aus drei getrennten Antworten](echtdaten/07-synoptik-drei-antworten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/07-synoptik-drei-antworten.jpg>

**Pegel mit Ganglinie: Messung, Gezeiten und Prognose getrennt, Messlücke bleibt**  
Version 0.9.0-dev · Szenario Y07 · Pegel mit Ganglinie · Stil horizont · 1440×860 · DPR 1  
![Pegel mit Ganglinie: Messung, Gezeiten und Prognose getrennt, Messlücke bleibt](echtdaten/08-pegel-ganglinie.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/08-pegel-ganglinie.jpg>

**Elbe ohne gelieferte Prognose: Das steht da, nichts wird ergänzt**  
Version 0.9.0-dev · Szenario Y07 · Pegel mit Ganglinie · Stil platin · 1440×860 · DPR 1  
![Elbe ohne gelieferte Prognose: Das steht da, nichts wird ergänzt](echtdaten/09-pegel-ohne-prognose.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/09-pegel-ohne-prognose.jpg>

**Wetterembleme: Blitzeis, Glätte, gefrierender Regen, Schnee, Frost, Nebel**  
Version 0.9.0-dev · Szenario Y08 · Wetterembleme · Stil horizont · 1440×860 · DPR 1  
![Wetterembleme: Blitzeis, Glätte, gefrierender Regen, Schnee, Frost, Nebel](echtdaten/10-wetterembleme.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/10-wetterembleme.jpg>

**Embleme bei 4-facher Pixeldichte**  
Version 0.9.0-dev · Szenario Y08 · Wetterembleme · Stil horizont · 420×330 · DPR 4  
![Embleme bei 4-facher Pixeldichte](echtdaten/11-wetterembleme-4x.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/11-wetterembleme-4x.jpg>

**Teilweise verfügbar: fehlende Kacheln schraffiert, veraltet und abgeschaltet benannt**  
Version 0.9.0-dev · Szenario Y09 · Teilweise verfügbare Daten · Stil horizont · 1440×860 · DPR 1  
![Teilweise verfügbar: fehlende Kacheln schraffiert, veraltet und abgeschaltet benannt](echtdaten/12-teilweise-verfuegbar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/12-teilweise-verfuegbar.jpg>

**Wetterstation: sechs Ebenen aus einem Aufruf**  
Version 0.9.0-dev · Szenario Y10 · Wetterstation: alles in einem Aufruf · Stil horizont · Modus Kombiniert · 1920×1080 · DPR 1  
![Wetterstation: sechs Ebenen aus einem Aufruf](echtdaten/13-wetterstation.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/13-wetterstation.jpg>

**Zugrichtung und Fünf-Minuten-Verlauf am Ort**  
Version 0.9.0-dev · Szenario Y11 · Niederschlagsverlauf am Ort · Stil horizont · 1440×860 · DPR 1  
![Zugrichtung und Fünf-Minuten-Verlauf am Ort](echtdaten/14-niederschlagsverlauf.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/14-niederschlagsverlauf.jpg>

**Abgelaufene Warnung nur auf ausdrücklichen Wunsch**  
Version 0.9.0-dev · Szenario Y12 · Warnungsrückblick · Stil horizont · 1440×860 · DPR 1  
![Abgelaufene Warnung nur auf ausdrücklichen Wunsch](echtdaten/15-warnungsrueckblick.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/15-warnungsrueckblick.jpg>

**Handy: Radar aus zwei Quellen**  
Version 0.9.0-dev · Szenario Y02 · Radarverlauf mit Lücke · Stil horizont · 390×844 · DPR 2  
![Handy: Radar aus zwei Quellen](echtdaten/16-handy-radar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/16-handy-radar.jpg>

**Handy: Pegel mit Ganglinie**  
Version 0.9.0-dev · Szenario Y07 · Pegel mit Ganglinie · Stil horizont · 390×844 · DPR 2  
![Handy: Pegel mit Ganglinie](echtdaten/17-handy-ganglinie.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/echtdaten/17-handy-ganglinie.jpg>

## Einbettung und Gerätediagnose

**Drei Karten in verschachteltem Shadow DOM mit strenger Inhaltsrichtlinie**  
Version 0.9.0-dev · Szenario lab/einbettung.html · 1500×1000 · DPR 1  
![Drei Karten in verschachteltem Shadow DOM mit strenger Inhaltsrichtlinie](einbettung/01-shadow-dom-csp.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/einbettung/01-shadow-dom-csp.jpg>

**Dieselbe Probe in Handygröße, 3-fache Dichte**  
Version 0.9.0-dev · Szenario lab/einbettung.html · 390×844 · DPR 3  
![Dieselbe Probe in Handygröße, 3-fache Dichte](einbettung/02-handy.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/einbettung/02-handy.jpg>

**Gerätediagnose: gemessen, berechnet, vom Browser genannt und ausdrücklich nicht messbar (Werte eines Rechners ohne Grafikkarte)**  
Version 0.9.0-dev · Szenario x01 · 1360×1180 · DPR 1  
![Gerätediagnose: gemessen, berechnet, vom Browser genannt und ausdrücklich nicht messbar (Werte eines Rechners ohne Grafikkarte)](einbettung/03-geraetediagnose.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/einbettung/03-geraetediagnose.jpg>

## Zielbilder und Umsetzung

**Zielbild 01 und Umsetzung**  
Version 0.9.0-dev · Szenario atmosphaere/09-bildausschnitt-zielbild · 2480×800 · DPR 1  
![Zielbild 01 und Umsetzung](konzeptvergleich/01-atmospheric-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/01-atmospheric-engine.jpg>

**Zielbild 02 und Umsetzung**  
Version 0.9.0-dev · Szenario synoptik/02-tief-platin · 2480×800 · DPR 1  
![Zielbild 02 und Umsetzung](konzeptvergleich/02-synoptic-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/02-synoptic-engine.jpg>

**Zielbild 03 und Umsetzung**  
Version 0.9.0-dev · Szenario zeitreise/01-zeitleiste · 2480×800 · DPR 1  
![Zielbild 03 und Umsetzung](konzeptvergleich/03-weather-time-machine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/03-weather-time-machine.jpg>

**Zielbild 04 und Umsetzung**  
Version 0.9.0-dev · Szenario vergleich/05-niederschlag · 2480×800 · DPR 1  
![Zielbild 04 und Umsetzung](konzeptvergleich/04-precipitation-engine.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/04-precipitation-engine.jpg>

**Zielbild 05 und Umsetzung**  
Version 0.9.0-dev · Szenario vergleich/01-profile · 2480×800 · DPR 1  
![Zielbild 05 und Umsetzung](konzeptvergleich/05-atmospheric-profile-study.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/05-atmospheric-profile-study.jpg>

**Zielbild 06 und Umsetzung**  
Version 0.9.0-dev · Szenario Handyansichten · 2480×800 · DPR 1  
![Zielbild 06 und Umsetzung](konzeptvergleich/06-gewitterradar-view-family.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg>

**Zielbild 07 und Umsetzung**  
Version 0.9.0-dev · Szenario gefahren/01-kueste-nacht · 2480×800 · DPR 1  
![Zielbild 07 und Umsetzung](konzeptvergleich/07-night-and-coastal-hazards.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/07-night-and-coastal-hazards.jpg>

**Zielbild 08 und Umsetzung**  
Version 0.9.0-dev · Szenario vergleich/09-blitzarten · 2480×800 · DPR 1  
![Zielbild 08 und Umsetzung](konzeptvergleich/08-lightning-inside-clouds.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/08-lightning-inside-clouds.jpg>

**Zielbild 09 und Umsetzung**  
Version 0.9.0-dev · Szenario gelaende/01-kueste-abend · 2480×800 · DPR 1  
![Zielbild 09 und Umsetzung](konzeptvergleich/09-cinematic-terrain-and-light.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/09-cinematic-terrain-and-light.jpg>

**Zielbild 10 und Umsetzung**  
Version 0.9.0-dev · Szenario vergleich/08-bewegung-0-30s · 2480×800 · DPR 1  
![Zielbild 10 und Umsetzung](konzeptvergleich/10-organic-cloud-motion.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/konzeptvergleich/10-organic-cloud-motion.jpg>

## Atmosphäre

**Hauptszene im Abendlicht: Cumulonimbus vor der Küste, Regen, angehobene Cluster**  
Version 0.9.0-dev · Szenario X01 · Hauptszene im Abendlicht · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Hauptszene im Abendlicht: Cumulonimbus vor der Küste, Regen, angehobene Cluster](atmosphaere/01-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/01-hauptszene.jpg>

**Hauptszene gegen die Abendsonne, Karte ohne Bedienleisten**  
Version 0.9.0-dev · Szenario X02 · Lebendige Wolke, 30 Sekunden · Stil horizont · Qualität Hoch · 1920×1080 · DPR 1  
![Hauptszene gegen die Abendsonne, Karte ohne Bedienleisten](atmosphaere/02-hauptszene-ohne-leisten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/02-hauptszene-ohne-leisten.jpg>

**Türme, Quellungen und Selbstschatten aus der Nähe**  
Version 0.9.0-dev · Szenario X01 · Hauptszene im Abendlicht · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Türme, Quellungen und Selbstschatten aus der Nähe](atmosphaere/03-nah.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/03-nah.jpg>

**Mehrzelliger Komplex in Gewitterlicht**  
Version 0.9.0-dev · Szenario W05 · Mehrzelliger Komplex · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Mehrzelliger Komplex in Gewitterlicht](atmosphaere/04-mehrzellig.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/04-mehrzellig.jpg>

**Hauptszene auf Platin bei Tag**  
Version 0.9.0-dev · Szenario W03 · Lichtstimmungen · Stil platin · Qualität Hoch · 1920×1080 · DPR 1  
![Hauptszene auf Platin bei Tag](atmosphaere/05-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/05-platin.jpg>

**Gewitterfront (Szenario P)**  
Version 0.9.0-dev · Szenario P · Gewitterfront · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Gewitterfront (Szenario P)](atmosphaere/06-front.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/06-front.jpg>

**Alle zehn Wolkenprofile über Europa**  
Version 0.9.0-dev · Szenario X03 · Alle Profile in Bewegung · Stil horizont · Qualität Hoch · 1920×1080 · DPR 1  
![Alle zehn Wolkenprofile über Europa](atmosphaere/07-alle-profile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/07-alle-profile.jpg>

**Mehrere Zellen in der Dämmerung**  
Version 0.9.0-dev · Szenario W05 · Mehrzelliger Komplex · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Mehrere Zellen in der Dämmerung](atmosphaere/08-daemmerung.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/08-daemmerung.jpg>

**Hauptszene im Ausschnitt der Zielbilder 01 und 05, ohne Cluster**  
Version 0.9.0-dev · Szenario X01 · Hauptszene im Abendlicht · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Hauptszene im Ausschnitt der Zielbilder 01 und 05, ohne Cluster](atmosphaere/09-bildausschnitt-zielbild.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/atmosphaere/09-bildausschnitt-zielbild.jpg>

## Blitze in, zwischen und unter Wolken

**Typ „in der Wolke“: verzweigter Kanal im Volumen, teils verdeckt, örtliches Leuchten**  
Version 0.9.0-dev · Szenario X04 · Blitz in der Wolke · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1920×1080 · DPR 1  
![Typ „in der Wolke“: verzweigter Kanal im Volumen, teils verdeckt, örtliches Leuchten](blitze/01-in-der-wolke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/01-in-der-wolke.jpg>

**Typ „Wolke zu Wolke“ mit gelieferter Zuordnung beider Wolken**  
Version 0.9.0-dev · Szenario X05 · Blitz von Wolke zu Wolke · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1920×1080 · DPR 1  
![Typ „Wolke zu Wolke“ mit gelieferter Zuordnung beider Wolken](blitze/02-wolke-zu-wolke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/02-wolke-zu-wolke.jpg>

**Typ „Wolke zum Boden“: Fußpunkt am gelieferten Ort**  
Version 0.9.0-dev · Szenario X06 · Bodenblitz · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1920×1080 · DPR 1  
![Typ „Wolke zum Boden“: Fußpunkt am gelieferten Ort](blitze/03-wolke-zum-boden.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/03-wolke-zum-boden.jpg>

**Ohne gelieferten Typ: nur diffuses Wetterleuchten**  
Version 0.9.0-dev · Szenario X07 · Typ unbekannt · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1920×1080 · DPR 1  
![Ohne gelieferten Typ: nur diffuses Wetterleuchten](blitze/04-typ-unbekannt.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/04-typ-unbekannt.jpg>

**Dieselbe Wolke ohne Ereignis bleibt dunkel**  
Version 0.9.0-dev · Szenario X08 · Dunkles Gewitter ohne Ereignis · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Dieselbe Wolke ohne Ereignis bleibt dunkel](blitze/05-ohne-ereignis.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/05-ohne-ereignis.jpg>

**24.000 Ereignisse: ein Lichtimpuls, alle Blitze gezählt**  
Version 0.9.0-dev · Szenario X09 · Sehr viele Blitze · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![24.000 Ereignisse: ein Lichtimpuls, alle Blitze gezählt](blitze/06-hohe-dichte.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/06-hohe-dichte.jpg>

**Gefahrenlage: Warnungen führen, Blitzlicht gedämpft**  
Version 0.9.0-dev · Szenario X15 · Alles zugleich · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Gefahrenlage: Warnungen führen, Blitzlicht gedämpft](blitze/07-gefahrenlage-gedaempft.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/07-gefahrenlage-gedaempft.jpg>

**Blitz in der Wolke bei Tageslicht**  
Version 0.9.0-dev · Szenario X04 · Blitz in der Wolke · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1440×860 · DPR 1  
![Blitz in der Wolke bei Tageslicht](blitze/08-am-tag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/blitze/08-am-tag.jpg>

## Gelände aus echten Höhen

**Küste im Abendlicht: Wasserglanz, flaches Gelände, Gewitter**  
Version 0.9.0-dev · Szenario X01 · Hauptszene im Abendlicht · Stil horizont · Qualität Hoch · Modus Atmosphäre · 1920×1080 · DPR 1  
![Küste im Abendlicht: Wasserglanz, flaches Gelände, Gewitter](gelaende/01-kueste-abend.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/gelaende/01-kueste-abend.jpg>

**Alpen aus echten Höhen (NASA SRTM30), nicht überhöht**  
Version 0.9.0-dev · Szenario X12 · Gelände: Alpen · Stil horizont · Qualität Hoch · 1920×1080 · DPR 1  
![Alpen aus echten Höhen (NASA SRTM30), nicht überhöht](gelaende/02-alpen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/gelaende/02-alpen.jpg>

**Harz und Thüringer Wald, nicht überhöht**  
Version 0.9.0-dev · Szenario X12 · Gelände: Alpen · Stil horizont · Qualität Hoch · 1440×860 · DPR 1  
![Harz und Thüringer Wald, nicht überhöht](gelaende/03-mittelgebirge.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/gelaende/03-mittelgebirge.jpg>

## Wasser

**Sturmflut: rote Abschnitte nur mit amtlicher Grundlage (simuliert), Glanz zurückgenommen**  
Version 0.9.0-dev · Szenario X13 · Wasserlicht und Sturmflut · Stil horizont · 1920×1080 · DPR 1  
![Sturmflut: rote Abschnitte nur mit amtlicher Grundlage (simuliert), Glanz zurückgenommen](wasser/02-sturmflut.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/wasser/02-sturmflut.jpg>

## Synoptik

**Dieselbe Lage auf Platin**  
Version 0.9.0-dev · Szenario W08 · Synoptik: Tiefdrucksystem · Stil platin · 1920×1080 · DPR 1  
![Dieselbe Lage auf Platin](synoptik/02-tief-platin.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/synoptik/02-tief-platin.jpg>

## Zeitreise

**Zeitreise mit Vorschaubildern, Zugbahn und Datenlücke**  
Version 0.9.0-dev · Szenario X14 · Gewitter-Zeitreise · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Zeitreise mit Vorschaubildern, Zugbahn und Datenlücke](zeitreise/01-zeitleiste.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/zeitreise/01-zeitleiste.jpg>

## Ansichtsfamilie

**Ansichtsfamilie: Classic, ohne neue Effekte**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Modus Cluster · 1440×860 · DPR 1  
![Ansichtsfamilie: Classic, ohne neue Effekte](ansichten/01-classic.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/01-classic.jpg>

**Ansichtsfamilie: Storm 3D**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Ansichtsfamilie: Storm 3D](ansichten/02-storm3d.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/02-storm3d.jpg>

**Ansichtsfamilie: Radar**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Modus Kombiniert · 1440×860 · DPR 1  
![Ansichtsfamilie: Radar](ansichten/03-radar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/03-radar.jpg>

**Ansichtsfamilie: Synoptik**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Modus Kombiniert · 1440×860 · DPR 1  
![Ansichtsfamilie: Synoptik](ansichten/04-synoptik.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/04-synoptik.jpg>

**Ansichtsfamilie: Gefahrenlage**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Ansichtsfamilie: Gefahrenlage](ansichten/05-gefahrenlage.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/05-gefahrenlage.jpg>

**Schalterblock für Bewegung, Blitze, Gelände, Licht und Qualität (Aufnahme im Standbildmodus, daher Bewegung aus)**  
Version 0.9.0-dev · Szenario X01 · Hauptszene im Abendlicht · Stil horizont · Qualität Hoch · Modus Kombiniert · 1440×860 · DPR 1  
![Schalterblock für Bewegung, Blitze, Gelände, Licht und Qualität (Aufnahme im Standbildmodus, daher Bewegung aus)](ansichten/06-schalter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/ansichten/06-schalter.jpg>

## Gefahrenlage und Küste

**Küste und Sturmflut bei Nacht, Abschnitte mit amtlicher Grundlage**  
Version 0.9.0-dev · Szenario W14 · Küste und Sturmflut · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Küste und Sturmflut bei Nacht, Abschnitte mit amtlicher Grundlage](gefahren/01-kueste-nacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/gefahren/01-kueste-nacht.jpg>

**Alle Ebenen zugleich, mit Gelände und Wasser**  
Version 0.9.0-dev · Szenario X15 · Alles zugleich · Stil horizont · Qualität Hoch · Modus Kombiniert · 1920×1080 · DPR 1  
![Alle Ebenen zugleich, mit Gelände und Wasser](gefahren/02-alles.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/gefahren/02-alles.jpg>

## Handy und Tablet

**Handy hoch: Storm 3D**  
Version 0.9.0-dev · Szenario X16 · Handy und Tablet · Stil horizont · Qualität Hoch · Modus Kombiniert · 390×844 · DPR 2  
![Handy hoch: Storm 3D](geraete/01-handy-storm3d.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/01-handy-storm3d.jpg>

**Handy hoch: Synoptik**  
Version 0.9.0-dev · Szenario W08 · Synoptik: Tiefdrucksystem · Stil horizont · 390×844 · DPR 2  
![Handy hoch: Synoptik](geraete/02-handy-synoptik.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/02-handy-synoptik.jpg>

**Handy hoch: Radar**  
Version 0.9.0-dev · Szenario W07 · Niederschlag dreifach · Stil horizont · 390×844 · DPR 2  
![Handy hoch: Radar](geraete/03-handy-radar.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/03-handy-radar.jpg>

**Handy hoch: Gefahrenlage**  
Version 0.9.0-dev · Szenario W14 · Küste und Sturmflut · Stil horizont · Qualität Hoch · Modus Kombiniert · 390×844 · DPR 2  
![Handy hoch: Gefahrenlage](geraete/04-handy-gefahren.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/04-handy-gefahren.jpg>

**Handy hoch: Classic**  
Version 0.9.0-dev · Szenario W18 · Ansichtsfamilie · Stil horizont · Modus Cluster · 390×844 · DPR 2  
![Handy hoch: Classic](geraete/05-handy-classic.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/05-handy-classic.jpg>

**Handy hoch: Zeitleiste aufgeklappt**  
Version 0.9.0-dev · Szenario X14 · Gewitter-Zeitreise · Stil horizont · Qualität Eco · Modus Kombiniert · 390×844 · DPR 2  
![Handy hoch: Zeitleiste aufgeklappt](geraete/06-handy-zeit.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/geraete/06-handy-zeit.jpg>

## Vergleiche (Profile, Licht, Winkel, Technik, 0.8 zu 0.9)

**Zehn Wolkenprofile, gleiche Kennung, Kamera und Licht**  
Version 0.9.0-dev · Szenario W03 · Lichtstimmungen · Stil horizont · Qualität Hoch · 640×440 · DPR 1  
![Zehn Wolkenprofile, gleiche Kennung, Kamera und Licht](vergleich/01-profile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/01-profile.jpg>

**Präzise, Weich, Interpoliert: ein Raster, ein Ausschnitt**  
Version 0.9.0-dev · Szenario W07 · Niederschlag dreifach · Stil platin · 640×440 · DPR 1  
![Präzise, Weich, Interpoliert: ein Raster, ein Ausschnitt](vergleich/05-niederschlag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/05-niederschlag.jpg>

**Dieselbe Wolke nach 0, 10, 20 und 30 Sekunden: gleiche Kamera, gleiche Daten**  
Version 0.9.0-dev · Szenario X02 · Lebendige Wolke, 30 Sekunden · Stil horizont · Qualität Hoch · 640×440 · DPR 1  
![Dieselbe Wolke nach 0, 10, 20 und 30 Sekunden: gleiche Kamera, gleiche Daten](vergleich/08-bewegung-0-30s.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/08-bewegung-0-30s.jpg>

**In der Wolke, Wolke zu Wolke, Wolke zum Boden, Typ unbekannt**  
Version 0.9.0-dev · Szenario X07 · Typ unbekannt · Stil horizont · Qualität Hoch · Modus Atmosphäre · 640×440 · DPR 1  
![In der Wolke, Wolke zu Wolke, Wolke zum Boden, Typ unbekannt](vergleich/09-blitzarten.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/09-blitzarten.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: hauptszene**  
Version 0.9.0-dev · Szenario w01 · Stil horizont · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: hauptszene](vergleich/10-vorher-nachher-hauptszene.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/10-vorher-nachher-hauptszene.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: gewitter**  
Version 0.9.0-dev · Szenario storm · Stil mitternacht · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: gewitter](vergleich/11-vorher-nachher-gewitter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/11-vorher-nachher-gewitter.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: front**  
Version 0.9.0-dev · Szenario front · Stil mitternacht · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: front](vergleich/12-vorher-nachher-front.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/12-vorher-nachher-front.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: nachtblitz**  
Version 0.9.0-dev · Szenario w04 · Stil horizont · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: nachtblitz](vergleich/13-vorher-nachher-nachtblitz.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/13-vorher-nachher-nachtblitz.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: mehrere-zellen**  
Version 0.9.0-dev · Szenario w05 · Stil horizont · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: mehrere-zellen](vergleich/14-vorher-nachher-mehrere-zellen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/14-vorher-nachher-mehrere-zellen.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: profile**  
Version 0.9.0-dev · Szenario w02 · Stil horizont · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: profile](vergleich/15-vorher-nachher-profile.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/15-vorher-nachher-profile.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: draufsicht**  
Version 0.9.0-dev · Szenario storm · Stil mitternacht · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: draufsicht](vergleich/16-vorher-nachher-draufsicht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/16-vorher-nachher-draufsicht.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: alpen**  
Version 0.9.0-dev · Szenario calm · Stil horizont · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: alpen](vergleich/17-vorher-nachher-alpen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/17-vorher-nachher-alpen.jpg>

**0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: classic-cluster**  
Version 0.9.0-dev · Szenario europe · Stil mitternacht · 1240×760 · DPR 1  
![0.8.0-dev und 0.9.0-dev, gleiches Szenario und gleiche Kamera: classic-cluster](vergleich/18-vorher-nachher-classic-cluster.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/vergleich/18-vorher-nachher-classic-cluster.jpg>

## Film

**Film: Radarverlauf aus zwei Quellen mit Zeitlücke, danach Zukunft ohne Prognose**  
Version 0.9.0-dev · Szenario scenario=y02&theme=horizont · 1100×720 · DPR 1  
[Film ansehen](filme/11-radarverlauf.mp4)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.0-dev/filme/11-radarverlauf.mp4>
