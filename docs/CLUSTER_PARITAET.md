# Cluster-Parität mit GewitterRadar

**Referenz:** `TheDaimos/gewitterradar`, Zweig `feature/v4.14-monitored-areas`, Commit `27b3996` (4.14.46 DEV), Modul `map.clusters-recent` 1.0.85. Originalentwicklung: Christian Köhler, Gemeinschaftslizenz Modell B. Die Referenz wurde nur gelesen. PME enthält eine eigene Umsetzung derselben Regeln, keine Kopie des Moduls.

## Nachweis
`tests/parity/run.mjs --ref <Ordner>` lädt das **echte Originalmodul**, gibt beiden Seiten dieselben erfundenen Blitze und vergleicht Cluster-IDs, Reihenfolge, Anzahl, Zustand, Größe, gedämpfte Position, Ausdehnung, Einzelblitze und die Einzelansicht (Farbe, Deckkraft, Größe, Dichtehinweis).

**Ergebnis: 19 Fälle, 120 Schritte, 0 Abweichungen.** Vier absichtlich eingebaute Fehler (Dämpfung, Zellgröße, Profilgrenze, Größenverhältnis) wurden jeweils erkannt.

Die Referenzergebnisse liegen als Prüfsummen in `tests/parity/golden.json`; CI prüft PME dagegen, ohne das GewitterRadar-Repository zu brauchen.

## Regeln
| Regel | Wert |
|---|---|
| Zeitfenster / aktiv | 120 min / 10 min |
| Zellen | Weltpixel (256·2^z), 135 px bis Stufe 5, dann 115, 96, 78, 62, 48, 36; innerhalb des Beobachtungsradius ×0,68 (mind. 26) |
| Größe | 27 + log2(Anzahl)·4,5, begrenzt auf 30–58 px |
| Extrem (violett) | aktuelle Blitze ≥ 120/80/48/30/20/12/8 je Stufe, oder doppelt so viele in 30 min mit mind. einem Viertel aktuell |
| Einzeln: Classic | Gefahrenzone immer; Beobachtung ab Stufe 8; außerhalb ab 12 |
| Early / Balanced / Late | Gewitterradius ab 9/10/11; Beobachtung ab 11/12/13; außerhalb ab 11/12/13 |
| Identität | gemeinsame Blitz-IDs (Jaccard), dann Nähe und Größenverhältnis; 15 s Aufbewahrung; Dämpfung 0,22 (ausgewählt) / 0,28 / 0,38 / 0,52 |

**Zoomzählung:** MapLibre rechnet mit 512-px-Kacheln. Kartenzoom z entspricht Stufe z + 1 des Originals (`clusterZoom`), gerundet auf ganze Stufen.

## Bewusste Abweichungen
| Punkt | Original | PME | Grund |
|---|---|---|---|
| Dichteanalyse der Einzelansicht | Zellen ab Bildschirmecke, nur sichtbarer Ausschnitt | Weltpixel, alle Blitze | Der violette Hinweis springt beim Verschieben nicht. Schwellen gleich; an Zellgrenzen kann das Kennzeichen einzelner Blitze anders fallen. |
| Zeichnung | HTML-Marker bzw. Canvas | WebGL, ein Zeichenaufruf | gleiche Maße und Farben, scharf bei jeder Pixeldichte |
| Schrift der Anzahl | 11 px | 11–13,6 px mit der Bubble | bessere Lesbarkeit großer Cluster |
| Helle Karten | – | Kontaktschatten, dunklerer Kern, kräftigerer Ring | Zahl bleibt weiß auf dunkel |
| Gefahr | Entfernung ≤ Gefahrenradius | zusätzlich `danger` je Blitz, falls die Anwendung es liefert (hat Vorrang) | Einstufung bleibt Sache der Anwendung |
| Wiedergabe | – | eigene, rein inhaltsbasierte IDs (`replay-<ältester Blitz>`) | jeder Zeitpunkt ergibt immer dieselben Cluster, auch rückwärts |
| Rechenaufwand | alle Paare | gemeinsame Blitze über ein Verzeichnis | gleiches Ergebnis; Zeiten in PERFORMANCE.md |

An der Datumsgrenze teilt sich eine Gruppe in zwei Cluster – wie im Original.
