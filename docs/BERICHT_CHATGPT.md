# Abschlussbericht PME 0.9.1-dev „Atmospheric & Lightning Refinement“ · 27.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian. Kein FINAL.

## 0. So liest du diesen Bericht
1. Abschnitt 1, dann die Bilder und Filme in Abschnitt 8.
2. Nachweis je Punkt: [ABNAHME_0.9.1.md](ABNAHME_0.9.1.md) · [Entscheidungen](../DECISIONS.md) D-41 bis D-44 · [Änderungen](../CHANGELOG.md)
3. Technik: [API](API.md#atmosphärische-blitze) · [Adapter](ADAPTER.md#gewitteraktivität) · [Leistung](PERFORMANCE.md) · [Architektur](ARCHITEKTUR.md#wolken)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=z07&theme=horizont> (z01 bis z10)
5. Vorgänger: [Bericht 0.9.0](BERICHT_0.9.md). Rückfallstand: `aacf17887504b100752effc5fb3c9ac2d3db44df`.

| Teil | Herkunft |
|---|---|
| Christians Eindruck vom Smartphone (0.9.0-dev) | echte Geräteprüfung, Sicht ohne Messwerte |
| Wetter, Aktivitätsstufen, Blitze | **erfunden**, im Bild als Simulation gekennzeichnet |
| Bilder, Filme und Zeiten | dieser Stand, Software-WebGL **ohne Grafikkarte** |
| 0.9.1 auf echten Geräten | **noch nicht geprüft** |

## 1. Das Wichtigste
- **Die Ursache der krisseligen Wolken ist gefunden und behoben.** Jeder Kameraschritt warf die Bildverfeinerung weg und zeigte ein einzelnes Rohbild in geringerer Auflösung. Jetzt wandert das vorige Bild lagerichtig mit.
- **Atmosphärische Blitze** beleben eine gelieferte Gewitterlage in fünf Stufen. Ohne Lieferung bleibt es dunkel, und gezählt wird nie etwas.
- **Ereignisblitze** reichen auf Wunsch auch ohne gelieferten Typ bis zum gemeldeten Ort, geführt als Illustration.
- **Die bisherigen Wolkenblitze sind unverändert.** Fünf Aufnahmen neben 0.9.0: mittlere Abweichung höchstens 0,5 von 255, keine dunkler.
- **Offen bleibt das Entscheidende:** Christians Blick auf 0.9.1 am Smartphone.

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

## 4. Leistung
Bis Stufe „Mittel“ kostet ein Bild in Bewegung 0 bis 4 % mehr, in „Hoch“ rund 10 %. „Automatisch“ wählt „Hoch“ nur mit deutlicher Reserve und geht sonst zurück. Atmosphärische Blitze kosten ohne Aktivität nichts und auf schwachen Geräten durch größere Abstände weniger. [Zahlen](PERFORMANCE.md).

## 5. Gefundene und behobene Fehler
| Befund | Betraf | Behebung |
|---|---|---|
| Körnung und Webmuster bei Kamerabewegung | bis 0.9.0 | Bildübernahme (D-41) |
| Helligkeitssprung beim Anfassen in „Hoch“ | bis 0.9.0 | gleiche Lichtproben (D-44) |
| Stilwechsel mit Gelände während eines Blitzes: Fehler in MapLibre | möglich seit 0.8, erst in 0.9.1 ausgelöst | Gelände wird vorher abgebaut |
| Ereignis ohne Ort konnte den Effekt abbrechen | bis 0.9.0 | wird übergangen |
| Gleiches Ereignis aus zwei Quellen leuchtete zweimal | bis 0.9.0 | gleicher Ort und gleiche Zeit zählen als eines |
| Atmosphärische Blitze lagen oft auf der abgewandten Wolkenseite | Entwicklung | meist auf der sichtbaren Seite |

## 6. Grenzen und Schwächen
1. Niemand hat 0.9.1 auf einem echten Gerät gesehen. Die Messungen zeigen die Richtung, nicht den Eindruck.
2. „Volle Stufe in Bewegung“ braucht eine Grafikkarte mit Reserve. Dieser Zweig ist hier nur im Code geprüft.
3. Die Umrechnung von Blitzraten in Stufen ist Gestaltung, keine Meteorologie. Die Anwendung sollte die Stufe selbst liefern.
4. Der Schein am Boden ist eine Fläche auf Höhe des Fußpunkts. An steilen Hängen folgt er dem Gelände nicht.
5. Anwendungen müssen „Illustration“ selbst anzeigen; PME kann das nicht erzwingen.
6. Die Ersatzkarte ohne WebGL zeigt keine Blitzeffekte und immer Cluster.
7. Weiter offen aus 0.9.0: echte Wetterdaten im Betrieb, Safari und iPhone, Synoptik fachlich, amtliche Uferabschnitte, einmaliger Speicherabbruch des Prüfrechners.

## 7. Bitte besonders prüfen
1. **Smartphone, Z09:** Bleibt die Wolke beim Drehen, Schieben und Zoomen ruhig und scharf?
2. **Z07 und Z10:** Bleibt die Bedienung so flüssig wie in 0.9.0?
3. **Z02:** Sind die fünf Stufen unterscheidbar? Ist „Sehr hoch“ zu viel oder zu wenig?
4. **Z11:** Gewitterstärke und gemeldete Blitze frei einstellen (✦ oben). Bleibt die Wolke bei stehender Karte ruhig?
5. **Z01:** Wirken die bisherigen Wolkenblitze unverändert?

## 8. Bilder und Filme
Alle Aufnahmen: [Galerie 0.9.1-dev](bilder/0.9.1-dev/GALERIE.md). Alles simuliert.

**Filme**
- [Kamerafahrt, links 0.9.0, rechts 0.9.1](bilder/0.9.1-dev/filme/01-kamerafahrt-vorher-nachher.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/01-kamerafahrt-vorher-nachher.mp4>
- [Hohe Aktivität bei bewegter Kamera](bilder/0.9.1-dev/filme/02-atmosphaere-hoch.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/02-atmosphaere-hoch.mp4>
- [Fünf Aktivitätsstufen](bilder/0.9.1-dev/filme/03-aktivitaetsstufen.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/03-aktivitaetsstufen.mp4>
- [Ereignisse ohne Typ mit Erdblitz](bilder/0.9.1-dev/filme/04-erdblitze-unbekannter-typ.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/04-erdblitze-unbekannter-typ.mp4>
- [Alles zusammen](bilder/0.9.1-dev/filme/05-alles-zusammen.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/filme/05-alles-zusammen.mp4>

**1 · Wolke während einer Drehung: 0.9.0, 0.9.1, ruhendes Bild**  
![1 · Wolke während einer Drehung: 0.9.0, 0.9.1, ruhendes Bild](bilder/0.9.1-dev/vergleich/02-bewegung-regenzelle.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/vergleich/02-bewegung-regenzelle.jpg>

**2 · Dasselbe am Gewitterturm**  
![2 · Dasselbe am Gewitterturm](bilder/0.9.1-dev/vergleich/02-bewegung-gewitterturm.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/vergleich/02-bewegung-gewitterturm.jpg>

**3 · Referenz Z01: bisheriger Blitz in der Wolke**  
![3 · Referenz Z01: bisheriger Blitz in der Wolke](bilder/0.9.1-dev/blitze/01-referenz-in-der-wolke.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/blitze/01-referenz-in-der-wolke.jpg>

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

**10 · Neue Schalter am Handy**  
![10 · Neue Schalter am Handy](bilder/0.9.1-dev/geraete/02-handy-schalter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.1-dev/geraete/02-handy-schalter.jpg>
