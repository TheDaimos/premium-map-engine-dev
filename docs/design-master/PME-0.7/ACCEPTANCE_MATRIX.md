# PME 0.7 · verbindliche Abnahme- und Evidenzmatrix
Status aller Punkte: TODO; ACCEPTED ausschließlich durch Christian. Tests an künstlichen Daten sind kein Live-/Gerätenachweis. Jeder Punkt bekommt Ergebnis, Testname, Commit, Datenklasse (synthetisch/offiziell/lokal), Plattform, ggf. Bild/Film und offene Abweichung. Keine Regressionen am Scope verstecken. Baseline 0.6.0-dev einfrieren, Tests unverändert ausführen, zusätzliche Fälle getrennt ausweisen.

| ID | Test | Abnahmebeleg |
|---|---|---|
| P0-01 | Baseline: sämtliche Unit-, Paritäts-, Browser-Tests; 19 Fälle/120 Schritte gegen GR | Befehle/Ergebnisse; keine veränderte Fixture zum Durchwinken |
| P0-02 | Identität eines Blitzes über Zoom, Pitch, History, Theme, Refresh; 50k Blitze, extreme Dichte, Danger außerhalb/innerhalb | exakte IDs, Summe, Einzelgefahr, unveränderte Paritätswerte, Picking |
| P0-03 | Beobachtungsradius 0/klein/groß, pan/zoom | gleiche Datenfläche bei gleicher Kamera, keine neue Kameraänderung |
| P0-04 | Fehlende/stale/teilweise/no-data Daten, Warnung ohne räumliche Grundlage | keine Entwarnung/Gefahr erfunden; echte Warnung sichtbar; Quellenstatus getrennt |
| P0-05 | Offizielle Warnflächen, Mehrfachpolygone/Löcher, gültige und ungültige Gewässerbasis | Originalgeometrie unverändert, gerade betroffener Abschnitt, keine Reduktion der Warnung |
| P0-06 | Shader/GL-Fehler, read/draw FBO, context lost/restore, dispose während restore, theme-Wechsel, hidden/0x0 | GL-Zustand vorher/nachher; Ressourcenbilanz; keine doppelten Loops; 2D-Fallback |
| P0-07 | Keine Providerabrufe/keine HA-Pflicht, Offline mit fehlender Basemap, Classic Adapter ohne WR | Netzwerk-/Abhängigkeitscheck, explizite Attribution und Fallback |
| ATM-01 | identische Zelle bei 0/30/55/70° und 4 Kompasswinkeln | Kontakt-/Schatten-, Anvil-, Turm- und Silhouetten-Belege |
| ATM-02 | alle acht Profile, fünf Lichtstimmungen, gleiches Seed | Bilder: einzigartige Körper, reproduzierbar; keine falsche Höhenangabe |
| ATM-03 | Regenvorhang bei niedrigem, mittlerem und hohem Pitch; Lücken | keine Vorhänge ohne Niederschlagsdaten, Abdeckungsmaske belegt |
| ATM-04 | Nachtblitz lokal; Duplicate/Replay/Themewechsel, reduced motion | Impuls genau einmal pro ID im definierten Replay, keine Live-Erfindung, kein permanenter rAF |
| ATM-05 | mehrere Zellen, Kamera-/Zeitsprung, History, Auflösung | kein Ghosting, adaptive Qualität, kein Flackern der Volumenbasis |
| ATM-06 | Grenzen und Labels über/unter Wolke, aktive Gefahren | Daten lesbar, keine unplausibel aufgemalte Geografie, Warnung bleibt adressierbar |
| SYN-01 | valid/invalid units, station pressure vs MSLP, field mask | keine Isobaren aus Stationsdruck/Punkten, nur valide Werte |
| SYN-02 | Raster-Sattel, Löcher, Plateaus, Naht, Antimeridian | numerische Topologie-/Maskentests, Label- und Zoombelege |
| SYN-03 | vier Fronttypen um 0/90/180/270° und Pitch, unbekannte Seite | korrekte Symbole/Seite, neutrale Linie bei fehlender Orientierung, kein erfundener Fronttyp |
| SYN-04 | Windsymbole, Einheiten, unterschiedliche Modelläufe | Richtungskonvention, valide Zeit/Quelle/Run, kein Bewegungsversprechen |
| TIME-01 | 2× vorwärts/rückwärts, random seek, identischer Zeitpunkt | deterministische ID-/Geometrie-/Seed-Werte, Bildvergleich bei gleicher Hardware |
| TIME-02 | Lücke/stale, Future vs History, Cancel/Update, Runwechsel, DST | explizite Zeitachse, keine Vermischung, richtige Zeitstempel |
| TIME-03 | beobachteter Track vs Forecast mit/ohne Band, fehlende IDs | keine erfundene Verbindung, getrennte Symbolik |
| TIME-04 | ATM + Radar + Synoptic + Cluster beim Play/Scrub, Abbruch/Seek schnell | Overlay-Zeitkonsistenz, keine ungewollte Kameraänderung oder Replay-Alerts |
| TIME-05 | 15 min Wiedergabe/Idle, Tab hide, Thumbnail-Budget | begrenzter Cache, kein kumulatives GPU/RAM-Wachstum, rAF nur bei Bedarf |
| PREC-01 | Roh-Raster: 0, trace, missing, hohe Werte, nodata | Quelle/Sample/Units unverändert, sichtbare Unterschiede |
| PREC-02 | präzise vs weich desselben Inputs & Viewports | Core-Alpha/RGB identisch in separater Effektausgabe; Halo außerhalb Core, nie außerhalb Coverage |
| PREC-03 | optional interpoliert, gleiche Inputwerte, Löcher, Rand | keine neuen Extrema, Maskierung, Picking liefert Originalwert, Anzeige deklarierter Modus |
| PREC-04 | reale freigegebene Radar-Geometrien oder ehrliche synthetische Kacheln, Naht, Zoom | keine Maskenlecks/Kachelnaht/Randartefakte, gleiche Daten nach Zoom |
| PREC-05 | alle Gefahrenlayer gleichzeitig, Niesel-/feuchte Straße ohne Radar | keine Trocken-Schlussfolgerung, Layerlegenden und Priorität |
| UX-01 | GR Classic, Storm 3D, Radar, Synoptic, Gefahr, Zeitreise kombiniert | je Modus funktionale Demo, gleicher Datensatz, Auswahl bleibt |
| UX-02 | 320, 360, 390, 430, 768, 1024, 1280, 1920 + Landscape | Karte maximal, kein horizontaler Overflow/Fenster-in-Fenster, Touch/Fokus, sichtbare Legende |
| UX-03 | neun Stile, Platin/Nacht Vergleich, 4× Inventar | native Abmessungen, CSS-Maxgröße, DPR-Test; kein Upscale als Hi-Res verkaufen |
| PERF-01 | Eco/Auto/High/Ultra 1/4/viele Wolken + 50k Blitze | median/p95 frame, CPU/GPU getrennt, Memory, Render-Zeit; Umgebung und Grenzen |
| PERF-02 | 10× open/close, 10× Thema, context loss, 2 Karten | keine Ressourcenduplikate, keine überzähligen rAF/Timer/Listener |
| PERF-03 | echtes Android/iOS/iPad/Desktop GPU, Safari/Firefox/Chromium | falls nicht verfügbar als offen markieren; Software-WebGL ≠ Geräteabnahme |
| DOC-01 | Art Direction-Review mit 7 Referenzen und 0.6-Vergleich | pro Bild Ziel, tatsächliches Rendering, Schwächen, Datenstatus und Checkliste |
| DOC-02 | CI/Versions-/Git-Verifikation, Artefakte, Handovers | eindeutiger DEV-Stand, SHA256, Remote-Commit, keine PROD/FINAL-Veränderung |

## Szenariokatalog (zusätzlich zu A–V erhalten)
W01 Hero-Cumulonimbus · W02 alle Profile · W03 Tageslichtvergleich · W04 Nachtblitz · W05 Mehrzelliger Komplex · W06 Radar mit Lücken/Tile-Seams · W07 Precip 3 Modi · W08 Synoptik Tiefdrucksystem · W09 vier Fronten · W10 isolierte Stationsdaten (kein Feld) · W11 Zeitreise mit echtem Gap · W12 Prognose-Laufwechsel · W13 beobachtete/gelieferte Tracks · W14 Coastal Hazard mit amtlicher Basis-Fixture · W15 sämtliche Layer/Cluster/Mobile · W16 Offline/NoData · W17 GPU Recovery · W18 Classic vs Storm/View Family · W19 Langzeit-Idle und Memory · W20 zwei Karten parallel. Alle Demo-Fixtures ausdrücklich künstlich, reproduzierbar, ohne echte HA-Daten.

## Galerie
Neue versionierte Galerie, keine alte überschreiben. Je Szene die gleiche Kamera in 0.6 und neuer DEV (wo möglich). Bilder Desktop 1920×1080, Tablet, Mobile portrait/landscape, Details in 4×-DPR soweit sinnvoll (nicht erzwungen im Betrieb). Freie Pan/Pitch/Rotate-Demos und kurze Videos: Tageswechsel, lokaler Gewitterimpuls, Zeitreise vor/zurück, Radar-Moduswechsel, Desktop/Mobile-Wechsel. Keine Musik erforderlich. Originale concept art nicht als Testbeleg bezeichnen. Für Bildvergleich feste Seeds, Zeiten, Layer und Kamera dokumentieren. Sichtprüfungen durch Agent, Christian bleibt finale Abnahmeinstanz.
