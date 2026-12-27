# Bericht PME 0.9.1-dev · Wolken und Blitze · 27.12.2026

> Von ChatGPT zusammen mit dem Himmel geprüft. Der Himmel ist seither 0.9.2-dev: [aktueller Bericht](BERICHT_CHATGPT.md). Stand 0.9.1: Commit `c479c83`.

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian. Kein FINAL.

## 0. So liest du diesen Bericht
1. Abschnitt 1, dann die Bilder und Filme in Abschnitt 8.
2. Umfang: Auftrag „Atmospheric & Lightning Refinement“ und alles, was Christian danach am 27.12. gewünscht hat.
3. Nachweis: [Abnahmematrix](ABNAHME_0.9.1.md) · [Entscheidungen](../DECISIONS.md) D-41 bis D-46 · [Änderungen](../CHANGELOG.md) · [Status](../DEVELOPMENT_STATUS.md)
4. Technik: [API](API.md) · [Adapter](ADAPTER.md) · [Leistung](PERFORMANCE.md) · [Architektur](ARCHITEKTUR.md)
5. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=z11>, Szenarien z01 bis z11
6. Vorgänger: [Bericht 0.9.0](BERICHT_0.9.md). Rückfallstand: `aacf17887504b100752effc5fb3c9ac2d3db44df`

| Teil | Herkunft |
|---|---|
| Wetter, Aktivitätsstufen, Blitze | **erfunden**, im Bild als Simulation gekennzeichnet |
| Bilder, Filme und Zeiten | dieser Stand, Software-WebGL **ohne Grafikkarte** |
| Eindruck vom Smartphone | Christians Sichtprüfung, ohne Messwerte |

## 1. Das Wichtigste
- **Die krisseligen Wolken sind behoben**, bei bewegter und bei stehender Karte. Christian am Smartphone: „fast verschwunden“, nach dem ersten von zwei Schritten.
- **Atmosphärische Blitze** beleben eine gelieferte Gewitterlage in fünf Stufen. Ohne Lieferung bleibt es dunkel, gezählt wird nie etwas.
- **Erdblitze reichen bis zum gemeldeten Ort**, auf Christians Entscheidung jetzt als Vorgabe, geführt als Illustration.
- **Das Labor** hat Regler für Gewitterstärke und gemeldete Blitze und lädt neue Versionen selbst.
- **Christians Urteil zum Gesamtstand einschließlich Himmel (27.12., 18:37):** „Sehr sehr gut, ich denke das können wir so lassen.“ Das ist ein Eindruck vom Handy und noch keine formelle Abnahme.

## 2. Krisselige Wolken
| Vermutung aus dem Auftrag | Befund |
|---|---|
| Unterbrechung der Verfeinerung | **Hauptursache**: Neubeginn bei jedem Kameraschritt |
| Shader-Rauschen, Sampling | **beteiligt**: festes Streumuster je Bildpunkt, in Bewegung nie gemittelt, sichtbar als Webmuster |
| Interne Auflösung | **beteiligt**: eine Stufe kleiner in Bewegung, dadurch grobe Körner auf dichten Displays |
| Übergang der Qualitätsstufen | **beteiligt**: nach dem Anhalten sprang das Bild zurück auf ein Rohbild; in „Hoch“ änderte sich die Helligkeit |
| Kanten | Folge der geringeren Auflösung |

| Drehung, Bewegtbild gegen ruhendes Bild | 0.9.0 | 0.9.1 |
|---|---|---|
| Abweichung, Stufe Mittel / Hoch (von 255) | 3,4 / 5,4 | 2,2 / 2,2 |
| erhaltene Feinzeichnung, Mittel / Hoch | 63 / 65 % | 80 / 85 % |
| Bild nach dem Anhalten | sofort Rohbild, dann Verfeinerung | weicher Übergang, am Ende bildpunktgleich |

**Nachtrag, 27.12. nachmittags.** Christian sah auf seinem Smartphone nur noch ein schwaches Flimmern. Ursache war nicht die Kamera, sondern die langsame Eigenbewegung der Wolke bei stehender Karte: Jedes Bild mischte 24 % eines Rohbilds ein. Jetzt folgt das vorige Bild der Wolke, 12 % kommen neu hinzu (D-46).

| Stehende Karte, Änderung der Feinzeichnung je Bild | vorher | jetzt | echte Bewegung |
|---|---|---|---|
| Stufe Mittel | 0,65 | 0,24 | 0,26 |

Der Preis: Das bewegte Bild ist minimal weicher als ein Standbild (Abweichung 1,7 statt 1,1 von 255).

Restunschärfe von etwa einem halben bis einem Bildpunkt bleibt in Bewegung. Bei sehr schnellen Schwenks kommen am Bildrand neue Bereiche zuerst geglättet herein.

## 3. Zwei Mechanismen
| | Atmosphärisch | Zu Ereignissen |
|---|---|---|
| Auslöser | Gewitteraktivität der Anwendung | geliefertes Ereignis mit Ort und Zeit |
| Ort | Gestaltung, in einer gelieferten Gewitterwolke | genau der gelieferte Ort |
| Formen | Leuchten, in der Wolke, Wolke zu Wolke | wie bisher, dazu Erdblitz bei unbekanntem Typ |
| Häufigkeit | nach Stufe, unregelmäßig | je Ereignis genau einmal |
| Wirkung auf Fachdaten | keine | keine; Marken und Cluster sind davon unabhängig |
| Vorgabe | an | an, seit Christians Entscheidung (D-45) auch der Erdblitz bei unbekanntem Typ |

Beide teilen sich ein Licht. Es leuchtet immer nur eine Quelle, Ereignisse gehen vor. Höchstens zwei Impulse je Sekunde.

Neu im Nachgang: Am Wolkenrand endete der Kanal unterhalb der Wolke in der Luft. Er reicht jetzt immer bis in die Wolke; verschoben wird nur sein oberes Ende, nie der gemeldete Fußpunkt.

## 4. Labor
| Neu | Wo |
|---|---|
| Gewitterstärke (fünf Stufen), gemeldete Blitze (0 bis 60 je Minute) | ✦ oben, auch unter „Steuerung“; wirkt sofort |
| Z11 freies Gewitter | Szenarioliste |
| Neue Version lädt sich beim Öffnen selbst, Stand mit Uhrzeit neben der Versionsnummer | Kopfzeile |

## 5. Leistung und Prüfung
- **Kamerabewegung:** bis Stufe „Mittel“ 0 bis 4 % mehr je Bild, „Hoch“ rund 10 %.
- **Stehende Karte mit lebender Wolke:** 9 bis 11 % mehr Rechenzeit je Wolkenbild, höchstens achtmal je Sekunde.
- **Automatisch geprüft:** 119 Unit-Tests, 19 Referenzfälle der GewitterRadar-Cluster, Prüfreihen für Bedienung, Bildreferenz, Wolken, Blitze, Himmel, Adapter, Einbettung, dazu Firefox und WebKit. Auf GitHub sind alle 13 Reihen für den letzten Codestand `8702c99` grün; danach kamen nur Bericht, Bilder und Filme hinzu.
- „Bewegung reduzieren“ schaltet Blitzimpulse ab.

[Zahlen](PERFORMANCE.md)

## 6. Gefundene und behobene Fehler
| Befund | Betraf | Behebung |
|---|---|---|
| Körnung und Webmuster bei Kamerabewegung | bis 0.9.0 | Bildübernahme (D-41) |
| Helligkeitssprung beim Anfassen in „Hoch“ | bis 0.9.0 | gleiche Lichtproben (D-44) |
| Stilwechsel mit Gelände während eines Blitzes: Fehler in MapLibre | möglich seit 0.8, erst in 0.9.1 ausgelöst | Gelände wird vorher abgebaut |
| Ereignis ohne Ort konnte den Effekt abbrechen | bis 0.9.0 | wird übergangen |
| Gleiches Ereignis aus zwei Quellen leuchtete zweimal | bis 0.9.0 | gleicher Ort und gleiche Zeit zählen als eines |
| Atmosphärische Blitze lagen oft auf der abgewandten Wolkenseite | Entwicklung | meist auf der sichtbaren Seite |
| Flimmern bei stehender Karte durch die Eigenbewegung der Wolke | bis 27.12. mittags | Bild folgt der Wolke (D-46) |
| Erdblitz endete am Wolkenrand in der Luft | 0.9.1 | Kanal reicht bis in die Wolke |
| Browser zeigten bis zu zehn Minuten die alte Laborfassung | immer | Versionsprüfung beim Öffnen |

## 7. Grenzen und offene Punkte
1. Alle Geräteeindrücke stammen von **einem** Smartphone und ohne Messwerte. Bildrate, Wärme und Akku sind offen.
2. Safari auf iPhone, iPad und Mac sowie Edge sind nicht auf echten Geräten geprüft.
3. **Keine echte Wettermessung war beteiligt.** Eine Anwendung ist nicht angebunden.
4. Die Umrechnung von Blitzraten in Stufen ist Gestaltung. Die Anwendung sollte die Stufe selbst liefern und „Illustration“ selbst anzeigen.
5. Der Schein am Boden folgt steilen Hängen nicht. Die Ersatzkarte ohne WebGL zeigt keine Blitzeffekte.
6. Weiter offen aus 0.9.0: Synoptik fachlich, amtliche Uferabschnitte, einmaliger Speicherabbruch des Prüfrechners.

## 8. Bilder und Filme
Alle Aufnahmen: [Galerie 0.9.1-dev](bilder/0.9.1-dev/GALERIE.md). Das Wetter ist überall simuliert.

**Filme**
- [Kamerafahrt, links 0.9.0, rechts 0.9.1](bilder/0.9.1-dev/filme/01-kamerafahrt-vorher-nachher.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/01-kamerafahrt-vorher-nachher.mp4>
- [Hohe Aktivität bei bewegter Kamera](bilder/0.9.1-dev/filme/02-atmosphaere-hoch.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/02-atmosphaere-hoch.mp4>
- [Fünf Aktivitätsstufen](bilder/0.9.1-dev/filme/03-aktivitaetsstufen.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/03-aktivitaetsstufen.mp4>
- [Ereignisse ohne Typ mit Erdblitz](bilder/0.9.1-dev/filme/04-erdblitze-unbekannter-typ.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/04-erdblitze-unbekannter-typ.mp4>
- [Alles zusammen](bilder/0.9.1-dev/filme/05-alles-zusammen.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/05-alles-zusammen.mp4>

**1 · Handy: Gewitterregler**  
![1 · Handy: Gewitterregler](bilder/0.9.1-dev/geraete/03-handy-gewitterregler.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/geraete/03-handy-gewitterregler.jpg>

**2 · Wolke während einer Drehung: 0.9.0, 0.9.1, ruhendes Bild**  
![2 · Wolke während einer Drehung: 0.9.0, 0.9.1, ruhendes Bild](bilder/0.9.1-dev/vergleich/02-bewegung-regenzelle.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/vergleich/02-bewegung-regenzelle.jpg>

**3 · Dasselbe am Gewitterturm**  
![3 · Dasselbe am Gewitterturm](bilder/0.9.1-dev/vergleich/02-bewegung-gewitterturm.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/vergleich/02-bewegung-gewitterturm.jpg>

**4 · Atmosphärisch in der Wolke**  
![4 · Atmosphärisch in der Wolke](bilder/0.9.1-dev/blitze/04-atmosphaerisch-in-der-wolke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/04-atmosphaerisch-in-der-wolke.jpg>

**5 · Atmosphärisch, Wolke zu Wolke**  
![5 · Atmosphärisch, Wolke zu Wolke](bilder/0.9.1-dev/blitze/06-atmosphaerisch-wolke-zu-wolke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/06-atmosphaerisch-wolke-zu-wolke.jpg>

**6 · Fünf Aktivitätsstufen**  
![6 · Fünf Aktivitätsstufen](bilder/0.9.1-dev/blitze/07-aktivitaet-stufen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/07-aktivitaet-stufen.jpg>

**7 · Erdblitz zu einem Ereignis ohne Typ, als Illustration**  
![7 · Erdblitz zu einem Ereignis ohne Typ, als Illustration](bilder/0.9.1-dev/blitze/09-erdblitz-unbekannter-typ.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/09-erdblitz-unbekannter-typ.jpg>

**8 · Alles zusammen**  
![8 · Alles zusammen](bilder/0.9.1-dev/blitze/10-alles-zusammen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/10-alles-zusammen.jpg>

**9 · Tag, Abendlicht, Nacht**  
![9 · Tag, Abendlicht, Nacht](bilder/0.9.1-dev/vergleich/01-tag-abend-nacht.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/vergleich/01-tag-abend-nacht.jpg>
