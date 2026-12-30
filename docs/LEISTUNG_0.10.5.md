# Leistung · Engine 0.10.5-dev gegen 0.10.4-dev · 30.12.2026

Premium Map Engine · Christian Köhler, Schöpfer und Projektgründer.

Gemessen im Browser (Chromium, Software-Grafik), mit der echten Engine. Ältere Fassung: Stand `9ddf2f3` (0.10.4-dev). Keine Grafikkarte in der Messumgebung: Gezählt werden Arbeitsschritte, keine Millisekunden. Wie es sich auf dem Telefon anfühlt, kann nur Christian beurteilen.

| Bereich | Messung | 0.10.4 | 0.10.5 |
|---|---|---|---|
| Radar, Karte in Bewegung | Downloads für 6 Kacheln bei 12 Antworten in 8 s (so fragt GewitterRadar) | 72 (66 abgebrochen) | 6 |
| Radar, Karte in Bewegung | Radarfläche im Bild mitten in der Bewegung | 0,4 % | 74 % (vollständig) |
| Wolken außerhalb des Bildes | Neu gezeichnete Bilder in 6 s | 43 | 4 |
| Wind bei Zoom 9 (Feld über Europa) | Teilchen-Berechnungen in 5 s, davon im Bild | 39 940, davon 5 | 39 404, davon 17 919 |
| Geneigte Karte (76°) | Kartenkacheln der Vektorkarte | 186 | 184 (bewusst gleich, sonst fehlen Ortsnamen) |
| Geneigte Karte | Bildquellen in der Ferne (Radar, Satellit, Gelände) | volle Auflösung | gröber (MapLibre-LOD 3 / 2,5) |
| Geneigte Karte (NDK, Variante D) | Wolken und Wind jenseits der 2,4-fachen Entfernung zur Mitte | gerechnet | nicht gerechnet |
| Geneigte Karte (NDK, Variante D) | Radar-Downloads in der Vergleichsszene bei 80° | 34 | 31 |

Wind: Gleich viel Rechenarbeit, aber fast die Hälfte statt 0,01 % davon ist zu sehen. Bisher war der Wind bei naher Ansicht praktisch unsichtbar. Der Rest liegt im Rand von 30 % je Seite, damit beim Verschieben sofort Teilchen da sind.

Regel (D-72): vorbereitet wird der Ausschnitt plus 30 % Rand, animiert wird nur Sichtbares; Abbruch eines Downloads ist keine Datenaussage; bei geneigter Karte enden Wetterdetails an der NDK-Grenze, die Karte bleibt klar (Variante D).

Dazu in GewitterRadar 4.14.54: Mit aktiver Engine lädt die verdeckte Leaflet-Karte keine Radarkacheln mehr (bisher dieselben Kacheln ein zweites Mal), die Engine bekommt die Antwort ohne Wartezeit.
