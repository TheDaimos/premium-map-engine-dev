# Änderungen

## 0.11.10-dev, Engine 0.10.7-dev – 2026-12-31

**Behoben: DWD-Radar blieb nach einiger Zeit leer** (Christian, 31.12.2026, 01:26, Bilder vom Telefon aus Weather Station Premium und GewitterRadar: anfangs Radar, später nur noch OPERA rund um Deutschland).

- Ursache, eingeführt in 0.10.5: Der gemeinsame Kachelvorrat war nur nach der Kacheladresse sortiert, in der Annahme, die Adresse enthalte die Radarzeit. Die DWD-Adressen (WMS) enthalten keine Zeit. Dadurch blieben Kacheln über neue Radarbilder hinweg stehen, und eine leere oder unvollständige DWD-Antwort blieb leer
- Jetzt: Schlüssel ist Adresse plus Radarzeit der Quelle (`validAt`), geladen wird weiterhin die Adresse; kein Bild ist älter als 5 Minuten (`MAX_AGE_MS`), auch bei Quellen ohne Zeitangabe. Die Ladefunktion der Anwendung bekommt die Radarzeit als `frame` mit
- Nachgestellt im Browser mit echten DWD-Kacheln: neue Radarzeit bei gleicher Adresse lädt neu
- Neu in `tests/unit/radar-store.test.mjs`: Altern der Bilder, Adresse statt Schlüssel beim Laden

## 0.11.9-dev, Engine 0.10.6-dev – 2026-12-30

**Erinnerungsschatz in der Verwaltung und Gelände wieder exakt** (Christian, 30.12.2026, 22:38).

- Profile → Profil: neue Karte „Erinnerungsschatz“ mit den letzten zehn Ständen des Profils, je mit Zeitraum („seit …“ oder „von – bis“, Dauer). Ein Tipp auf „Zu diesem Stand“ schaltet zurück, „Unterschied zu jetzt“ zeigt die Änderungen in Worten. Neuer Knopf „Rückgängig“: zum zuletzt davor aktiven, lauffähigen Stand; ein zweiter Tipp schaltet wieder zurück. So lässt sich hin und her vergleichen und eingrenzen, seit wann ein Fehler auftritt. Offene Karten wechseln beim nächsten Öffnen, wie bisher. Jeder Stand bleibt eine unveränderliche Revision; gelöschte oder nicht lauffähige Stände sind benannt, aber nicht wählbar
- Der Verlauf je Profil hält jetzt 100 statt 40 Einträge, damit zehn Stände auch neben Revisionen, Abnahmen und Rückfällen sicher hineinpassen
- Behoben (CI zu 0.10.5): Die gröbere Ferne galt auch für die Höhendaten. Dadurch saßen Orte im Gebirge bis zu 2,8 px neben ihrem Bildpunkt (TER8-02), das Gelände kam nach Kontextverlust verändert zurück (PERF8-02), und die Wetterstation meldete „Höhendaten fehlen“. Jetzt nur noch Radar und Satellit; die Marke hängt an der Quelle, so bekommt sie nach Stilwechsel oder Kontextverlust auch eine neu angelegte Quelle
- Neu `custom_components/premium_map_engine/frontend/panel/memory.js`, `tests/unit/memory.test.mjs`
- Engine 0.10.5-dev bleibt als hochgeladener Stand erhalten (Verbund `0.10.5-dev`, Commit `509e458`)
- Prüfungen: `tests/ha/live.py` prüft jetzt „Rückgängig“ und hin und her in echtem Home Assistant (neu, Bild `6b-erinnerungsschatz`); Versionsangaben der Engine in `live.py` und `wsp.py` auf 0.10.6-dev nachgezogen (in 0.11.8 vergessen, deshalb rot)

## 0.11.8-dev, Engine 0.10.5-dev – 2026-12-30

**Radar lädt zuverlässig, Unsichtbares und Fernes jenseits der NDK-Grenze wird nicht mehr gerechnet**, nach Christians Befunden vom Telefon (GewitterRadar und Weather Station Premium, 30.12.2026).

- Radar (`precipitation` 0.9.3-dev): Ein neuer Kachelplan oder eine neue Radarebene brach bisher alle laufenden Downloads ab, jede Ebene hatte einen eigenen Vorrat, und abgebrochene Kacheln erschienen schraffiert. Anwendungen, die je Antwort eine neue Ebene anlegen oder bei jeder Kartenbewegung neu planen, luden dadurch ständig von vorn
- Neu: ein gemeinsamer Kachelvorrat aller Radarebenen einer Seite (`createTileStore`, 160 Kacheln, Schlüssel ist die Kacheladresse mit Radarzeit). Downloads laufen weiter, solange jemand wartet oder sie begonnen haben; ein Abbruch löst nur den Wartenden. Höchstens 6 gleichzeitig, 15 s Zeitlimit, zwei Wiederholungen bei Netz- und Serverfehlern, keine bei 4xx. Ein veralteter Plan erzeugt keine Schraffur mehr
- Messung mit echter Engine, GewitterRadar nachgestellt (12 Antworten in 8 s, Kacheln 1,2–2,8 s): bisher 72 Downloads für 6 Kacheln und kein Radar während der Bewegung, jetzt 6 Downloads und durchgehend Radar
- Rand wie in GewitterRadar (Christian, 30.12.): sichtbarer Bereich plus 30 % ringsherum ist vorbereitet, animiert wird nur, was zu sehen ist. So ruckelt Drehen und Verschieben nicht, und die Daten stehen sofort bereit
- Wolken: Die Eigenbewegung ruht, wenn kein Wolkengebiet im Ausschnitt plus 30 % Rand liegen kann (dazu Radius plus 60 km), und läuft nach dem Verschieben wieder an. Ein leeres Wolkenbild wird nicht mehr schrittweise verfeinert (gemessen: 4 statt 43 Bilder in 6 s, wenn alle Wolken außerhalb liegen). Bisher liefen leere Vollbild-Durchgänge weiter. Pro Bild wurden Wolken schon vorher auf den sichtbaren Ausschnitt beschnitten
- Wind: Teilchen entstehen nur im sichtbaren Teil des Felds plus 30 % Rand je Seite und entstehen neu, wenn sie ihn verlassen. Bisher waren sie über das ganze Feld verteilt (etwa Europa); bei naher Ansicht wurde fast jedes unsichtbar berechnet und projiziert. Liegt das Feld ganz außerhalb, ruht die Schleife
- Nebel des Krieges (NDK) bei geneigter Karte, Variante D nach Entscheidungsvorlage (Christian, 30.12.2026, 21:57): Ab 55° Neigung blenden Wolken und Wind ab der 1,8-fachen Entfernung zur Kartenmitte aus und enden bei der 2,4-fachen; Radarkacheln jenseits der Grenze (zwei Zoomstufen unter der Mitte) werden weder geladen noch gezeichnet. Die Karte bleibt bis zum Horizont klar. Wählbar `setScene({far:'fog'})`: Bodennebel deckt die Ferne zu (Variante B). Bildquellen (Radar, Satellit) laden ferne Kacheln gröber (MapLibre-LOD 3 / 2,5); ausgenommen bleiben die Vektorkarte (sonst verschwanden bei 76° Ortsnamen im Vordergrund) und die Höhendaten (sonst saßen Orte im Gebirge bis 3 px daneben, CI TER8-02). Blitze, Warnflächen, Ortsnamen und die Karte bleiben immer. Neu `src/core/far.js`, `tests/unit/far.test.mjs`. Entscheidungsvorlage mit Bildern A–D bei Christian
- Unverändert geprüft: Animationen ruhen bei verstecktem Tab, verdeckter oder größenloser Karte (`activityOf`); Sterne nur bei sichtbarem Himmel; Blitzlicht nur während eines Ereignisses

## 0.11.7-dev, Engine 0.10.4-dev – 2026-12-29

**Gelände für die Anwendungen**, bisher nur im Labor (Auftrag Christian, 29.12.2026).

- Verwaltung → Speicher: Knopf „Höhendaten laden“. Einmaliger Download von 37 MB aus dem öffentlichen PME-Repository, mit Fortschritt, Abbruch und Fortsetzung. Fester Stand, jede Datei mit Größe und Prüfsumme (`contracts/terrain.json`). Ohne Knopfdruck kein Abruf, Unvollständiges wird nie ausgeliefert, selbst abgelegte Höhendaten werden nie überschrieben
- Deutschland DGM200 (200 m), übriges Mitteleuropa SRTM30 (rund 900 m), Bereich 3–17° Ost, 44–57° Nord. Außerhalb bleibt die Karte flach
- Profile GR-DEV und WSP-DEV enthalten `terrain.relief3d`. Der Client fragt Höhen nur ab, wenn Profil oder Anwendung Gelände nennen (`scene.shading` oder `scene.terrain`). Für andere Anwendungen ändert sich nichts
- `setScene({shadingStrength})` 0,3–2, Vorgabe 1 wie bisher. Dunkle Stile brauchen bei Nacht mehr
- Schummerung läuft ab zwei Stufen über der Auflösung der Höhen aus, statt zu verwaschen. Ohne Schummerung zeigt die Übersicht wieder das einfache Relief
- Neue Codes `terrain.download_failed`, `terrain.own_data`

## 0.11.6-dev, Engine 0.10.3-dev – 2026-12-29

**Wolken bleiben scharf, Nacht wird lesbar**, nach Christians Befunden vom Gerät.

- Automatische Qualität: Das ruhende Wolkenbild hat jetzt einen eigenen Regler, der bei „Hoch“ beginnt. Bisher galt eine Stufe für Bewegung und Stand. Ohne GPU-Zeitabfrage steckt Wartezeit in jeder Messung, deshalb landete sie auf Telefonen auf „Eco“ und stieg im Stand nicht wieder an
- In Bewegung regelt weiter die gemessene Zeit; das Budget passt jetzt zur Messart (10 ms mit, 24 ms ohne GPU-Zeitabfrage)
- `clouds`: neue Option `nightLight` 0–1 hellt Wolken bei Nacht kühl auf. Vorgabe 0, das bisherige Bild bleibt
- `setBaseMap({occlude})`: Bei geneigter Karte verdecken Wolken die Ortsnamen dahinter, in der Draufsicht stehen sie darüber. Vorgabe aus
- Gewässernamen auf der OpenFreeMap-Karte: Im Stil „Aurora Color“ war der Saum so hell wie die Schrift. Der Saum nimmt jetzt die Wasserfarbe, wenn der Kontrast sonst unter 2,5 liegt

## 0.11.5-dev, Engine 0.10.2-dev – 2026-12-29

**Gewitterwolken in sechs Formen**, nach Christians Befund aus GewitterRadar: Alle Gewitterwolken sahen gleich aus.

- Ursache: Der Bauplan `storm` hat feste Turmplätze und immer denselben Schirm, nur die Quellungen kommen aus der Kennung
- Neu je Wolkengebiet: `form: single | growing | multi | super | line | decaying`. Türme, Höhen, Breiten und Schirm kommen aus der Kennung. Reine Gestaltung, keine Einstufung des Gewitters
- Ohne `form` bleibt die bisherige Gewitterwolke bitgleich
- Mehr Wolken zugleich: 16 bis 24 je nach Qualitätsstufe, bisher 10 bis 16. Das Budget an Bildpunkten und Schritten ist unverändert

Der neue Verbund kommt als neue Revision der DEV- und EXPERIMENTAL-Profile. Aktiviert wird sie von Hand unter „Updates“.

## 0.11.4-dev – 2026-12-28

**Zweiter Anlauf für 3-Finger-Joe.** 0.11.3 griff auf Christians Gerät nicht ein. Seine zweite Messung enthält erstmals den Screenshot selbst: Die App bricht nur einen der drei Finger ab, für die anderen beiden kommt gar kein Ende, auch nicht am Zeiger. Genau darauf hatte sich der Schutz verlassen.

- Ein Abbruch gilt jetzt für alle aufliegenden Finger. Weitere Belege: neuer erster Finger, neu vergebener Zeiger, ein Finger ohne jede Regung über zwei fremde Berührungen
- Beide Messungen vom Gerät nachgerechnet: Bei jeder Berührung zählt die Karte genau die echten Finger. Auf einer Karte abgespielt, dreht und zoomt kein einzelner Finger mehr

## 0.11.3-dev – 2026-12-28

**3-Finger-Joe behoben**, auf Grundlage der ersten Messung von Christians Android-Gerät. Bestätigung auf dem Gerät steht aus.

- Ursache: Nach dem Drei-Finger-Screenshot meldet die Android-App weiter Finger, die niemand auflegt. MapLibre machte deshalb aus einem Finger eine Zweifingergeste
- Schutz im Client: Nachgewiesene Phantomfinger zählen für die Karte nicht mehr. Verschieben, Zoomen, Drehen, Neigen und Doppeltipp bleiben die Gesten von MapLibre. Gilt für alle Engine-Fassungen und das öffentliche Labor
- Diagnose „Schutz vor Phantomfingern“: greift gerade ein, Störungen, bereinigte Ereignisse. Die Gestenmessung zeigt weiter, was der Browser wirklich meldet, und dazu, was die Karte zählt

## 0.11.2-dev – 2026-12-28

Christians Befund: Es gab keinen erreichbaren Menüpunkt für den GitHub-Schlüssel. Ursache: Das Zahnrad an der Integration öffnete seit 0.10.0 die Verwaltung statt der Einstellungen; die Prüfung hatte den Dialog nur über die Schnittstelle aufgerufen.

- GitHub-Schlüssel direkt unter Diagnose → Export2Git eintragen, ersetzen und entfernen; gespeichert wird nur ein geprüfter
- Zahnrad öffnet wieder die Einstellungen (Betrieb, Export2Git)
- Gestenmessung sagt, was für „Nach Git übertragen“ noch fehlt

## 0.11.1-dev – 2026-12-28

Christians Befund: Gespeicherte Berichte waren auf dem Handy nicht wiederzufinden. Ursache im Quellcode der Home-Assistant-App für Android: Dateien, die erst im Browser entstehen, bekommen dort einen Namen aus Zufallszeichen.

- Berichte und Messungen kommen in Home Assistant als Download vom Server und behalten ihren Namen; die Adresse gilt nur für diese Datei und läuft nach zehn Minuten ab
- Nach dem Speichern steht dort, wo die Datei liegt und wie sie heißt
- „Teilen“ in der Gestenmessung, wo der Browser es anbietet

## 0.11.0-dev – 2026-12-28

Auftrag „Export2Git, zentrale Diagnosearchitektur und 3-Finger-Joe“. Vorgänger: 0.10.2-dev, Commit `cf081cf`, Zweig `frozen/v0.10.2-dev`. Engine unverändert 0.10.1-dev. **3-Finger-Joe ist noch nicht behoben,** diese Fassung misst ihn.

- **Export2Git:** Übertragung auf Knopfdruck vom Server in das private Exportrepository, feste Zieladresse, eindeutige Kennung, nie Überschreiben, wartender Export nach Störung, Archivpfad und Commit in der Verwaltung; Zugang unter Konfigurieren → Export2Git
- **Diagnosevertrag** `pme.diagnosis_contract.v1`: zehn Bereiche, 20 Anbieter mit Messwerten und Einheiten; spätere Module melden sich mit `diagnostics.register()` an, ohne Änderung an Export2Git
- **Diagnose** nach Bereichen, eingeklappt, mit Einzel-, Auswahl- und Gesamtexport; der letzte Stand einer geschlossenen Karte bleibt zehn Minuten lesbar
- **Gestenmessung** im Laboratory, im öffentlichen Labor und auf Freigabe in jeder angebundenen Anwendung: Finger, Zeiger, Kartengesten, Marken, Widersprüche, Versuch „Gesten der Karte neu starten“
- Elf neue Codes (`interaction.*`, `export.*`); Umschlag `pme.repository_export.v2` ersetzt v1

## 0.10.2-dev – 2026-12-28

Engine unverändert 0.10.1-dev. Die Prüfung mit der echten OpenFreeMap-Karte in der CI zeigte: Auf langsamen Rechnern dauert der erste vollständige Aufbau über 15 Sekunden, und die Wetterstation wäre unnötig zur internen Karte gewechselt.

- Client wartet bis 45 Sekunden auf den ersten vollständigen Aufbau; die Karte ist schon vorher zu sehen. Ein blockierter Worker wird davon getrennt nach 6 Sekunden erkannt

## 0.10.1-dev – 2026-12-28

Auftrag PME-01 „Visuelle Realerprobung und erste optionale Client-Anbindung“. Vorgänger: 0.10.0-dev, Commit `a34342e`, Zweig `frozen/v0.10.0-dev`. Partner: Weather Station Premium 3.9.0 DEV (`WSP-3.9.xx`).

- **Laboratory in der Verwaltung:** echte Karte mit Ortswahl (Kaltenkirchen, Norddeutschland, Elbe, Weser, Hunte), hellen und dunklen Stilen, Profilen, Ebenen mit Deckkraft, Grenzen, Ortsnamen und Markierungen
- **Vergleich A/B:** interne Karte der Wetterstation neben der PME, gleiche Angaben, gleicher Ausschnitt, gekoppelt oder frei, mit erfundenen oder echten Daten der Wetterstation
- **Laufende Karten:** Anwendung mit Version, Karteninstanz, Profil, Engine, Zustand, Kartenebenen, Kartenfehler, fehlende Kacheln, letzte Meldung
- Client meldet `connection`, wenn die Integration verschwindet oder zurückkommt; laufende Karten bleiben stehen
- Engine: `setBaseMap()` für Grenzen und Ortsnamen, Warnflächen ohne Stufenangabe (`unrated`, Vorgabe aus), Zeichen für Messstelle, Niederschlag, Blitz und Markierung
- Behoben: Warnung in der Konsole beim schnellen doppelten Stilwechsel; Prüfung MOT8-03 wartet auf langsamen Rechnern
- Prüfstand `tests/ha/wsp.py`: beide Projekte zusammen in echtem Home Assistant, auch die Aktualisierung von 0.10.0

## 0.10.0-dev – 2026-12-27

Auftrag „Central Integration, Profile Management & Consumer Diagnostics“ vom 27.12.2026. Vorgänger: 0.9.2-dev, Commit `9495a7e`, Zweig `frozen/v0.9.2-dev`. **Die Engine zeichnet unverändert;** in `src/` änderte sich nur die Versionsnummer.

- Home-Assistant-Integration `premium_map_engine`: Einrichtung über die Oberfläche, Optionen, Neuladen, vollständiges Entfernen, Reparaturhinweise, Diagnose, Deutsch und Englisch
- Versionspool: unveränderliche Module mit Prüfsummen, jeder Inhalt einmal gespeichert, mehrere Engine-Fassungen gleichzeitig, absturzsicheres Einspielen, Bereinigung nach Referenzen
- Neun Profile (GR, WSP, LAB je STABLE, DEV, EXPERIMENTAL) mit unveränderlichen Revisionen, Vergleich, Rückfall, Sicherungen, Abnahme nur durch Administrator
- Consumer Registry mit Handshake, Lebenszeichen und getrennten Befunden je Anwendung und Fenster
- Diagnosezentrale mit fünf Ebenen, 30 festen Codes, Export ohne private Angaben
- Verwaltung in der Seitenleiste, zehn Bereiche, für Desktop, iPad und Handy
- Browser-Client und Vorlage für den Rückfall auf die eigene Karte der Anwendung
- Labor: Plattform-Prüfstand mit Störungen auf Knopfdruck, Vorschau der Verwaltung
- Konzepte für GewitterRadar (Grundlage V4.14.46 DEV) und Weather Station Premium (3.8.65 DEV)
- Auslieferung über den Deploy Relay Agent V2 (Zweig `PME-0.10.xx`), Installationspaket, Beschreibung für HACS; CI prüft in einem echten Home Assistant

## 0.9.2-dev – 2026-12-27

Wünsche von Christian nach dem Auftrag 0.9.1. Vorgänger: 0.9.1-dev, Commit `c479c83`. Wolken, Blitze, Cluster und Wetterdaten sind gegenüber 0.9.1 unverändert.

**Celestial Engine** (neu, D-52)
- Der Himmel ist ein eigener Teil der PME: `src/celestial/`, ohne Zugriff auf Wetterdaten. `getSky()` nennt Stand, Grund für einen leeren Himmel und zu jeder Angabe „berechnet“ oder „illustrativ“
- In der Ansicht „Gefahrenlage“ ist der Himmel standardmäßig aus; Schalter „Himmel“: automatisch, in jeder Ansicht, aus (D-53)

**Sonne, Mond und Sterne** (neu, D-47 bis D-50)
- Mond aus Christians Hi-Res-Bildern: Silbermond mit berechneter Phase, Blutmond bei echten Mondfinsternissen samt Teilphasen (D-50); Szenario Z14
- Sternschnuppen in vier Stärken mit langem Schweif und nachleuchtender Spur, mit den echten Tagen großer Ströme, Milchstraße, helle Planeten; Szenario Z13
- Echter Sternenhimmel mit Sternbildern und deutschen Namen, funkelnd, nahe dem Horizont stärker; Schalter „Sternenhimmel“ (aus, Sterne, Sterne und Sternbilder)
- Echte Himmelsrichtung und Mondphase zur betrachteten Zeit, Wolken und Gelände verdecken sie; `moonAt`, `getSky()`, dritter Wert in `setLighting`
- Behoben: Wolken leuchteten kurz nach Sonnenuntergang auf (D-51)
- Labor: Knopf ☀/☾ dreht die Karte hin und zurück, Szenario Z12; Neigung bis 85 Grad
- Labor: lädt eine neue Version beim Öffnen selbst und zeigt ihren Zeitpunkt oben

## 0.9.1-dev – 2026-12-27

Auftrag „Atmospheric & Lightning Refinement“. Rückfallstand: 0.9.0-dev, Commit `aacf178`. Anlass: Christians erste Prüfung auf seinem Android-Smartphone.

**Ruhige Wolken**
- Behoben: Krisselige Wolken beim Drehen, Schieben, Zoomen und Neigen. Das vorige Bild wird lagerichtig übernommen, die Wolke bleibt scharf (D-41)
- Nach dem Anhalten und bei neuen Daten blendet das Bild weich über statt neu zu beginnen
- Bei stehender Karte folgt die Feinzeichnung der Eigenbewegung der Wolke; das restliche Flimmern sinkt auf das Maß der echten Bewegung (D-46)
- Leistungsstarke Geräte behalten in Bewegung ihre volle Stufe, solange Zeitreserve da ist
- Behoben: Helligkeitssprung beim Anfassen der Karte in Stufe „Hoch“ (D-44)
- Blitzlicht wird über mehrere Durchgänge gemittelt und bei bewegter Kamera mitgeführt

**Atmosphärische Blitze** (neu, D-42)
- Leuchten, Blitze in der Wolke und zwischen Wolken nach gelieferter Gewitteraktivität in fünf Stufen; ohne Lieferung nichts
- Keine Wirkung auf Zählung, Cluster, Gefahr, Warnungen oder Historie; im Bild als Illustration benannt

**Ereignisblitze**
- Neu: Erdblitz bis zum gemeldeten Ort als Illustration bei unbekanntem Blitztyp; seit Christians Entscheidung Vorgabe, abschaltbar (D-43, D-45)
- Behoben: Am Wolkenrand endete der Kanal unterhalb der Wolke in der Luft
- Neu: dezenter Schein auf dem Gelände und Lichtbahn auf dem Wasser; Wolken vor dem Kanal verdecken ihn
- Dasselbe Ereignis mit anderer Kennung oder ohne ID leuchtet nur einmal
- Behoben: Ereignis ohne Ort konnte den Effekt abbrechen
- Meldet der WeatherRouter „cloud“, entsteht kein Erdblitz

**Bedienung und Adapter**
- Sechs neue Schalter, unabhängig voneinander; sie überstehen Ansicht, Stil und neue Daten
- `strikesFromHomeAssistant`, `activity` in `fromGewitterRadar`, `lightningOptions`, `readActivity`
- Labor: Szenarien Z01–Z11; Regler „Gewitterstärke“ und „Gemeldete Blitze“ unter ✦ und in der Steuerung

**Weitere Korrekturen**
- Behoben: Stilwechsel mit 3D-Gelände konnte einen MapLibre-Fehler auslösen, wenn gerade ein Blitz leuchtete
- Behoben: Warnungen des Browsers beim Löschen alter Texturen nach Kontextverlust

**Seit dem Abschluss von 0.9.0**
- Behoben: „Einzelblitze“ sprang beim Wechsel der Ansicht zurück auf Cluster. Die Wahl bleibt jetzt erhalten, auch mit Wolken und Blitzlicht (D-39)
- Behoben: Neue Daten über den Adapter schalteten das Blitzlicht der gewählten Ansicht ab
- Labor: Höhen für Deutschland aus dem DGM200 des BKG (200 statt 900 m), außerhalb weiter NASA SRTM30; Quellenvermerk mit Verweisen (D-38, D-40)
- Labor: Maßstab, Legende und Bedienleiste rücken über einen mehrzeiligen Quellenvermerk, er bleibt immer lesbar
- Höhenwerkzeug: GRID-ASCII, mehrere Quellen mit Vorrang, wählbare Rundung

## 0.9.0-dev – 2026-12-27

Auftrag „Real Weather, Performance & Integration Readiness“. Rückfallstand: 0.8.0-dev, Commit `4ee8028`. Optik, Cluster und Qualitätsstufen aus 0.8 sind unverändert.

**Echte Datenformen**
- Adapter für zehn Antworten des veröffentlichten WeatherRouter 1.0.7: Radarmosaik, Warnungen, Blitze, Wind, Temperatur, Synoptik, Pegel, Messstellen, Zugrichtung, Zeitreihen
- Neue Ebene `radar-tiles`: mehrere Radarquellen, nie vermischt; DWD-Vorrang, Ausschlüsse und Messmaske bildpunktgleich zu GewitterRadar; Kacheln holt die Anwendung
- Gelieferte Isobaren werden gezeichnet statt neu berechnet; Modellzentren gelten als abgeleitet
- Fällt eine Quelle weg, verschwindet ihre Ebene und der Grund wird genannt; bisher blieb das alte Bild stehen
- Veraltete Rasterfelder treten sichtbar zurück

**Neue Bausteine**
- Verlaufsbild für Pegel und Niederschlag mit Messung, Gezeiten und Prognose, Lücken, Tastaturbedienung und Tabelle
- Liste zum Datenstand: veraltet, teilweise, fehlend, mit Grund
- Wetterembleme in 4× für Blitzeis, Glätte, gefrierenden Regen, Schnee, Frost und Nebel; Messwerte unter Messstellen
- Werkzeug für feinere Höhenkacheln aus GeoTIFF, Übersicht geeigneter Quellen

**Leistung**
- 3D-Gelände braucht ein Viertel der Dreiecke bei gleichem Bild; die Hauptszene zeichnet dadurch rund 40 % schneller
- Stilwechsel übersetzt keine Shader mehr (12 Wechsel: 192 → 0) und lädt weniger als halb so viele Daten hoch
- Wasserglanz ruht bei stehender Kamera; ungenutzte Beschriftungsbilder werden freigegeben
- Radarbilder werden zwei- bis viermal so schnell aufbereitet, bei gleichem Kern
- Kantenglättung ab doppelter Pixeldichte aus; `pixelRatio` begrenzbar
- „Automatisch“ behält die gefundene Qualitätsstufe über Stilwechsel
- Behoben: Nach einem einzelnen langsamen Wolkenbild blieb die Bewegung dauerhaft stehen

**Labor**
- Szenarien Y01–Y12 mit Antworten im Format des WeatherRouter (alle Werte erfunden)
- Gerätediagnose mit Bildrate, Bildzeiten, Stufe, Speicher und Bericht zum Kopieren; nicht messbare Werte stehen als solche da
- Einbettungsprobe: Shadow DOM, strenge Inhaltsrichtlinie, mehrere Karten (`lab/einbettung.html`)

**Paketbau:** keine Größengrenze mehr, nur noch ein Hinweis bei großen Sprüngen (D-36).

**Verhalten geändert:** entfallene Adapter und Umstieg siehe [ADAPTER.md](docs/ADAPTER.md#umstieg-von-08).

## 0.8.0-dev – 2026-12-25

Auftrag „Cinematic Weather & Terrain“ (`docs/design-master/PME-0.8/`). Rückfallstand: 0.7.0-dev, Commit `cdde5e2`.

**Wolken**
- Zusammenhängende Körper: ungleich große Türme wachsen weich aus einer Masse, der Schirm geht ohne Absatz aus dem Turm hervor; glatte und stark quellende Partien wechseln
- Weit gestreutes Licht formt den Turm im Ganzen, Schatten bleiben kühl und gezeichnet statt schwarz
- Feinere Schritte nur am Wolkenrand: keine Rillen mehr auf steilen Flanken in den Stufen Mittel und Hoch
- Behoben: Die Diagnose meldete kurz „verfeinert“, obwohl ein neuer Wolkenkörper noch nicht gezeichnet war
- Volle Tiefe auch bei flachem Blick und auf großen Karten: Teile eines Körpers fehlen nicht mehr
- Ruhige Binnenbewegung (Aus, Sanft, Lebendig), wiederholbar und in der Zeitreise an die betrachtete Zeit gebunden; „Sanft“ ist Vorgabe

**Blitze**
- Vier Erscheinungen: in der Wolke, Wolke zu Wolke, zum Boden, diffuses Leuchten – nur nach geliefertem Typ und gelieferter Zuordnung
- Der Kanal liegt im Volumen und wird davon verdeckt; das Licht dringt örtlich durch die Quellungen
- Ein weicher Impuls statt zweier; gleichzeitige Ereignisse leuchten schwach mit
- Behoben: Nach verborgenem Tab oder Rücksprung aus der Zeitreise konnten ältere Blitze nachträglich aufleuchten

**Karte**
- Ein gemeinsames Licht für Himmel, Dunst, Wolken, Regen, Gelände und Wasser; „Automatisch“ nach Sonnenstand zur betrachteten Zeit
- Himmel und Horizont ohne Kante, lange Schatten laufen weich aus
- Gelände in 3D mit gelieferter Höhenquelle; im Labor NASA SRTM30 von der Nordsee bis zu den Alpen
- Himmelsspiegelung und Sonnenbahn auf den Wasserflächen der Grundkarte
- Regenvorhänge silbergrau statt streifig; „Weich“ mit deutlicherem Saum bei unverändertem Kern

**Sonstiges**
- Schalterblock für Effekte, Labor mit X01–X20
- Windsymbol auch bei Sturm über 4×; Windströmung hält jetzt auch in einer weggescrollten Karte an
- Behoben: Bei Verlust des Grafikkontexts während des Zeichnens blieb eine Ausnahme zurück; mit 3D-Gelände griff die Karte danach auf Objekte des alten Kontexts zu
- **Verhalten geändert:** Blitze ohne `strikeType` zeigen keinen Kanal mehr. Wolken bewegen sich ohne Angabe sanft; bisher standen sie still.

## 0.7.0-dev – 2026-12-25

Auftrag „Premium Map Engine Next Generation“ (`docs/design-master/PME-0.7/`). Rückfallstand: 0.6.0-dev, Commit `486181a`.

**Atmosphäre**
- Neue Wolkentechnik: plastische Körper aus Quelltürmen, deren Besonnung und Himmelslicht im Worker vorgerechnet werden; Feinstruktur, Selbstschatten und Streuung im Shader
- Zehn Profile (neu: aufgelockert, Schauerkomplex), sechs Lichtstimmungen (neu: Goldenes Licht); gleiche Kennung ergibt immer dieselbe Wolke
- Ruhende Ansichten verfeinern sich über wenige Bilder und stehen dann still
- Niederschlagsvorhänge mit Fallstreifen, nur unter dem Wolkenkörper und nur aus dem Raster
- Blitzkanal beginnt an der Wolkenunterseite; örtliches Licht enger begrenzt
- Himmel, Horizontdunst, Geländeschummerung, Stil „Horizont“; Neigung bis 78°
- Grenzen und Ortsnamen liegen unter den Wolken

**Neu**
- Synoptik: Isobaren, Druckzentren, vier Fronttypen, Windfiedern oder -pfeile, Temperaturfeld
- Zeitmodell mit Messung, Analyse, Prognose, Modelllauf, Kenntnisstand und Lücken; Zeitleiste mit Vorschaubildern; Zugbahnen
- Niederschlag: Originalwert-Abfrage mit fünf Zuständen, Kacheln ohne Naht
- Ansichtsfamilie: Classic, Storm 3D, Radar, Synoptik, Gefahrenlage, Zeitreise; angehobene Cluster mit Führungslinie in 3D
- Ersatzkarte ohne WebGL
- Labor: Szenarien W01–W20, Ansichtsleiste, Details neben der Karte

**Behoben**
- Ein Blitz konnte nach einem Stilwechsel oder einer Lieferlücke ein zweites Mal leuchten
- Gelieferte Entfernungen galten nach einem Wechsel des Bezugsorts weiter
- Warnungen mit unbrauchbarer Geometrie verschwanden still; jetzt Ereignis `rejected`

## 0.6.0-dev – 2026-12-24

Auftrag „PME-002 – Atmospheric & Lightning Experience“. Rückfallstand: 0.5.0-dev, Commit `0ac44e5`.

**Blitze**
- Eigene Cluster-Engine mit nachgewiesener Parität zu GewitterRadar 4.14.46 (19 Fälle, 120 Schritte, 0 Abweichungen); vier Auflösungsprofile
- Premium-Bubbles, Kreuze und Gefahrensterne als Shader, scharf bei jeder Pixeldichte, eigene Fassung für helle Karten
- Vier Darstellungsmodi, stabile Auswahl, Cluster-Navigation über die API, deterministische Wiedergabe
- Beobachtungs-, Gewitter- und Gefahrenradius mit stufenloser Innenaura
- Räumliche Blitze: feinerer Kanal, tritt hinter Wolken zurück; jeder Blitz leuchtet live höchstens einmal

**Atmosphäre**
- Acht Wolkenarten, Amboss, dunkle Basis, quellende Ränder; fünf Lichtstimmungen, optional gelieferte Sonnenposition
- Niederschlagsvorhänge nur aus dem gelieferten Raster
- Warnfüllungen liegen unter den Wolken, Konturen darüber

**Karte**
- Neun Stile mit eigenem Charakter (Uferlinien, Gradnetz, Küstenleuchten, Himmel), Staatsgrenze mit Farbband, vereinfachte Weltkarte offline
- Interpolierter Niederschlag ohne Treppen, weiche Klassenkanten
- Gefahrenzeichen für 13 Gefahrenarten, Kontur nach Stufe, abgelaufene Warnungen in der Historie, Hervorhebung ausgewählter Warnungen und Abschnitte
- Nachtansicht

**Technik**
- Behoben: GPU-Objekte blieben bei jedem Stilwechsel liegen; eigene Ebenen fehlten nach einem Kontextverlust; Bild blieb stehen, wenn ein gleich heller Blitz an anderer Stelle leuchtete
- Behoben: Eine verborgene Karte zeichnete gelegentlich endlos weiter (Umrechnung auf Größe 0×0 in MapLibre)
- GL-Zustand vollständig gesichert, Aufräumen auch nach Shaderfehlern, keine Schleife zwischen Blitzen oder bei verborgener Karte
- Qualität Eco bis Ultra, Automatik nach gemessener Renderzeit, begrenzte Bildpuffer
- Adapter für GewitterRadar, WSP, WSP PRO, WeatherRouter (neutrale Form) und PEGELONLINE
- Labor: Szenarien K–V, Handy-Oberfläche mit der Karte im Mittelpunkt, Vollbild, Handyvorschau, Leistungsanzeige

## 0.5.0-dev – 2026-12-24

- Volumenwolken (Raymarching durch 3D-Rauschen) mit Sonnenlicht, Selbstschatten, Türmen, Amboss und Bodenschatten
- Verzweigte 3D-Blitze an den gelieferten frischen Einschlägen; die Wolke leuchtet mit; höchstens zwei Impulse je 2,4 s; aus bei „Bewegung reduzieren“
- Wolken treten beim Hineinzoomen zurück; „Automatisch“ drosselt sich auf langsamen Geräten
- Simulierter Niederschlag mit natürlicher Struktur und doppelter Auflösung
- Standortmarker mit ruhigem Puls; Labor-Oberfläche überarbeitet

## 0.4.0-dev – 2026-12-24

Nach Christians Handybildern mit der OpenFreeMap-Grundkarte.

- Ortsnamen weichen Pegeln, Winter-, Wind- und Warnsymbolen
- Straßen liegen unter dem Niederschlag statt dunkel darüber
- Pegelsymbol steht mit der Spitze auf dem Messpunkt und verdeckt den Standort nicht
- Warnbeschriftungen und „Keine Daten“ haben Vorrang vor Ortsnamen
- Legende verdeckt die Quellenangabe nicht mehr

## 0.3.0-dev – 2026-12-24

Nach Christians Prüfung auf einem Android-Handy.

- Ortsnamen und Ringzahlen sind Kartensymbole und weichen Warn-, Pegel- und Blitzsymbolen aus
- Symbole werden beim Herauszoomen kleiner
- Küstensaum ohne Zacken
- Labor auf schmalen Schirmen: mehr Kartenfläche, einzeilige Zeitsteuerung, kurze Simulations- und Legendenbeschriftung
- Windströmung besser sichtbar

## 0.2.0-dev – 2026-12-24

Überarbeitung nach Christians Sichtprüfung des öffentlichen Labors.

- Rangfolge: bestätigte Gewässer-/Küstenabschnitte über Grenzen und Ringen (neuer Slot `hazard`); Niederschlag tritt unter Warnflächen zurück
- Warnflächen: Kontur und Beschriftung (Gefahrenart, Stufe); Muster erst beim Antippen (`options.patterns: 'always'` erzwingt es). Geometrie unverändert
- Niederschlag: zusätzlicher, gekennzeichneter Darstellungsmodus `smooth` (interpoliert, Labor-Standard). `precise` und `soft` unverändert
- „Keine Daten“ auf der Karte, Datenstand-Hinweise, markierte Zeitlücke, Zeitskala und Uhrzeit
- Gezeichnete Symbole für Blitze (Alter: Größe und Deckkraft), Pegel (mit Name und Wert) und Messpunkte; Zugpfeil mit Richtung und Tempo
- Wind, Wolken (in der Draufsicht nur ein Hauch), Grenzen, Standortmarker, Maßstab und Quellenangabe zurückgenommen
- Stile: Flusslinien in dunklen Themen sichtbar, Küstensaum offline, Aurora Color überarbeitet

## 0.1.0-dev (24.12.2026)
- Erste DEV-Basis: Core und Renderervertrag, neun Themen, Offline- und OpenFreeMap-Grundkarte.
- Layer: Niederschlag (Präzise/Weich), Warnflächen, Gewässerabschnitte, Pegel, Blitze, Messpunkte, Zugrichtung, Wind, stilisierte Wolken.
- Premium Map Laboratory mit Szenarien A–J, Zeitachse, Vergleich, Live-Vorschauen.
- Unit- und Browser-Prüfungen, Paketbau, CI, vorbereitete Pages-Auslieferung.
