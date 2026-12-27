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

Restunschärfe von etwa einem halben bis einem Bildpunkt bleibt in Bewegung. Bei sehr schnellen Schwenks kommen am Bildrand neue Bereiche zuerst geglättet herein.

## 3. Zwei Mechanismen
| | Atmosphärisch | Zu Ereignissen |
|---|---|---|
| Auslöser | Gewitteraktivität der Anwendung | geliefertes Ereignis mit Ort und Zeit |
| Ort | Gestaltung, in einer gelieferten Gewitterwolke | genau der gelieferte Ort |
| Formen | Leuchten, in der Wolke, Wolke zu Wolke | wie bisher, dazu Erdblitz bei unbekanntem Typ |
| Häufigkeit | nach Stufe, unregelmäßig | je Ereignis genau einmal |
| Wirkung auf Fachdaten | keine | keine; Marken und Cluster sind davon unabhängig |
| Vorgabe | an | an; Erdblitz bei unbekanntem Typ **aus** |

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
4. **Z06:** Soll GewitterRadar den Erdblitz bei unbekanntem Typ einschalten?
5. **Z01:** Wirken die bisherigen Wolkenblitze unverändert?

## 8. Bilder und Filme
BILDER
