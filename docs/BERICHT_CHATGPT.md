# Bericht PME 0.9.2-dev · Celestial Engine · 27.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Nichts ist abgenommen**; ACCEPTED vergibt nur Christian. Kein FINAL, keine Integration.

## 0. So liest du diesen Bericht
1. 0.9.2 enthält den Himmel. Wolken, Blitze und Gewitterregler: [Bericht 0.9.1](BERICHT_0.9.1.md). Beides zusammen hat ChatGPT am 27.12. positiv bewertet.
2. Neu seit dieser Bewertung: eigenes Modul, Gefahrenlage ohne Himmel, Herkunft je Angabe, eigene Prüfreihe. **Die Darstellung ist unverändert.**
3. [Abnahmematrix 0.9.2](ABNAHME_0.9.2.md) · [Entscheidungen](../DECISIONS.md) D-47 bis D-53 · [Änderungen](../CHANGELOG.md) · [Status](../DEVELOPMENT_STATUS.md) · [API](API.md) · [Architektur](ARCHITEKTUR.md)
4. Labor: <https://thedaimos.github.io/premium-map-engine-dev/lab/?scenario=z12> (z12 bis z14)

## 1. Umsetzung der Punkte aus der Zweitbewertung
| Punkt | Umsetzung |
|---|---|
| Himmel in „Gefahrenlage“ standardmäßig aus, nicht entfernt | Schalter „Himmel“: automatisch (Vorgabe), in jeder Ansicht, aus. Beim Wechsel der Ansicht ist alles sofort wieder da |
| Eigenständige Celestial Engine | `src/celestial/` mit einer Schnittstelle. Sie kennt nur Zeit, Ort, Lichtstil, Ansicht und Schalter, keine Wetterdaten |
| Messung, Berechnung, Illustration getrennt | `getSky().basis` nennt zu jeder Angabe „berechnet“ oder „illustrativ“; Regel steht verbindlich in `AGENTS.md` |
| Gesamtstand bleibt 0.9.1 | **von Christian anders entschieden:** Der Himmel ist 0.9.2-dev, 0.9.1 endet mit Commit `c479c83` |
| Alle visuellen Funktionen bleiben | sechs Himmelsansichten vor und nach dem Umbau: größte Abweichung 3 von 255 |
| Offene Prüfungen bleiben dokumentiert | Abschnitt 4 und [Status](../DEVELOPMENT_STATUS.md) |
| Geschützte Rückfallreferenz | erst nach Christians ausdrücklicher Abnahme; Vorgehen in [HANDOVER](../HANDOVER.md) |
| 0.10 DEV, Pilot mit GewitterRadar auf VM109 | nicht begonnen, wartet auf eigenen Auftrag |

## 2. Was echt ist und was Gestaltung
| Teil | Echt | Gestaltung |
|---|---|---|
| Sonne, Mond | Himmelsrichtung, Mondphase, Neigung der Mondscheibe; unter dem Horizont fehlen sie | Höhe gestaucht auf höchstens 10,5 Grad im Bild, Scheiben vergrößert |
| Mondfinsternis | Zeitpunkt, Größe und Lage des Erdschattens; gegen vier bekannte auf 0,03 Größe und 4 Minuten genau | Farbe aus Christians Blutmondbild |
| Sterne, Sternbilder | Katalog, Richtung zu Zeit und Ort, Helligkeit, Farbe | Sternbilder auf 30 % verkleinert, damit ihre Form erhalten bleibt |
| Planeten | Stellung von Merkur bis Saturn, gegen vier bekannte Tage geprüft | |
| Milchstraße | Lage am Himmel | bewusst zart; ein kräftigerer Entwurf sah wie Bewölkung aus |
| Sternschnuppen | Tage, Ausstrahlungspunkte und Geschwindigkeiten von acht Strömen | Zeitpunkt, Bahn, Häufigkeit: im Bild viel häufiger als in der Natur |

- **Vier Stärken** auf Christians Hinweis: schwach und schnell (50 %), normal (31 %), hell mit nachleuchtender Spur (15 %), Feuerkugel (4 %).
- **Sichtbarkeit:** Dämmerung und Mondlicht nehmen schwache Sterne weg. Wolken und Gelände verdecken alles. Bei den Lichtstilen „Gewitter“ und „Bedeckt“ bleibt der Himmel leer.
- **Schnittstelle:** `setLighting(profil, sonne, mond, { time, lngLat })`, `getSky()`, `setScene({ stars, moon, twinkle })`, `moonImages`. Die Bibliothek enthält keine Mondbilder; ohne sie zeichnet sie den Mond selbst.
- **Blutmond** erscheint nur bei echten Finsternissen. Er lässt sich zusätzlich als Gestaltung wählen und heißt dann im Schalter auch so.
- **Neigung** jetzt bis 85 statt 78 Grad, sonst wäre kein Himmel im Bild.

## 3. Leistung und Prüfung
- Sterne werden nur gezeichnet, wenn Himmel im Bild ist. Funkeln löst höchstens neun Kartenbilder je Sekunde aus.
- In „Gefahrenlage“, bei „Bewegung reduzieren“ und bei verborgener Karte entfällt das.
- **Automatisch geprüft:** 122 Unit-Tests, 19 Referenzfälle der Cluster, 10 Browser-Prüfreihen, dazu Firefox, WebKit und OpenFreeMap. Auf GitHub sind alle 14 Reihen für Commit `a05ac5d` grün; danach kamen nur Dokumente, Bilder und Aufnahmeskripte hinzu.

## 4. Grenzen und offene Punkte
1. **Akku, Wärme und Bildrate** mit Sternenhimmel sind auf keinem Gerät gemessen. Christians Eindruck stammt von einem Smartphone.
2. Safari auf iPhone, iPad und Mac sowie Edge sind nicht auf echten Geräten geprüft.
3. **Keine echte Wettermessung war beteiligt**, keine Anwendung ist angebunden.
4. Sternbilder, die in der Natur übereinander stehen, überlappen sich im Bild, etwa Adler und Schütze.
5. Ein fester Lichtstil „Nacht“ zeigt einen gestalteten Mond und im Labor den Sternenhimmel um 21 Uhr UTC, nicht den der gewählten Uhrzeit.
6. In „Gefahrenlage“ fehlen nur die Himmelskörper. Himmelsfarbe und Licht auf den Wolken folgen weiter der Tageszeit.

## 5. Bilder und Filme
Alle Aufnahmen: [Galerie 0.9.2-dev](bilder/0.9.2-dev/GALERIE.md). Das Wetter ist überall simuliert.

**Filme**
- [Totale Mondfinsternis im Zeitraffer](bilder/0.9.2-dev/filme/01-mondfinsternis.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/filme/01-mondfinsternis.mp4>
- [Perseidennacht in Echtzeit](bilder/0.9.2-dev/filme/02-sternschnuppennacht.mp4) · <https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/filme/02-sternschnuppennacht.mp4>

**1 · Storm 3D und Gefahrenlage in derselben Nacht**  
![1 · Storm 3D und Gefahrenlage in derselben Nacht](bilder/0.9.2-dev/vergleich/01-gefahrenlage.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/vergleich/01-gefahrenlage.jpg>

**2 · Sonne am Wintermittag**  
![2 · Sonne am Wintermittag](bilder/0.9.2-dev/himmel/01-sonne-mittag.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/01-sonne-mittag.jpg>

**3 · Sonnenuntergang hinter einer Gewitterwolke**  
![3 · Sonnenuntergang hinter einer Gewitterwolke](bilder/0.9.2-dev/himmel/02-sonnenuntergang.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/02-sonnenuntergang.jpg>

**4 · Silbermond mit Orion**  
![4 · Silbermond mit Orion](bilder/0.9.2-dev/himmel/03-silbermond.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/03-silbermond.jpg>

**5 · Großer Bär mit dem Großen Wagen**  
![5 · Großer Bär mit dem Großen Wagen](bilder/0.9.2-dev/himmel/04-grosser-baer.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/04-grosser-baer.jpg>

**6 · Jupiter in den Zwillingen**  
![6 · Jupiter in den Zwillingen](bilder/0.9.2-dev/himmel/05-jupiter.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/05-jupiter.jpg>

**7 · Milchstraße in einer mondlosen Augustnacht**  
![7 · Milchstraße in einer mondlosen Augustnacht](bilder/0.9.2-dev/himmel/06-milchstrasse.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/06-milchstrasse.jpg>

**8 · Mondfinsternis in sechs Schritten**  
![8 · Mondfinsternis in sechs Schritten](bilder/0.9.2-dev/himmel/07-mondfinsternis.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/07-mondfinsternis.jpg>

**9 · Sternschnuppen in vier Stärken und nachleuchtende Spur**  
![9 · Sternschnuppen in vier Stärken und nachleuchtende Spur](bilder/0.9.2-dev/himmel/08-sternschnuppen.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/himmel/08-sternschnuppen.jpg>

**10 · Handy: Blick zum Mond**  
![10 · Handy: Blick zum Mond](bilder/0.9.2-dev/geraete/01-handy-mond.jpg)  
<https://raw.githubusercontent.com/TheDaimos/premium-map-engine-dev/main/docs/bilder/0.9.2-dev/geraete/01-handy-mond.jpg>
