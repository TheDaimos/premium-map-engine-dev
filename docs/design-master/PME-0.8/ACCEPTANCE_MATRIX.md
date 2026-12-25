# PME 0.8 · Abnahme und Nachweise
Alle neu definierten Punkte TODO, ACCEPTED nur Christian. Alle bisherigen Matrixpunkte 0.7 unverändert wiederholen. Keine bloßen Aktualisierungen von Golden-Screenshots ohne Vorher/Nachher-Nachweis. Echte GPU/Touch/HA-Integration/Live-Daten separat (nicht im Auftrag zugesagt).
| ID | Verpflichtende Prüfung | Nachweis |
|---|---|---|
| P0-01 | Baseline 0.7 75/75 Unit, bestehende Paritätsreferenz, 19 Fälle/120 Schritte, alle Browser/Fachregressionen | Befehle, Referenzcommit, tatsächliche Ergebnisse |
| P0-02 | 50k Blitze, dedup/Zoom/Theme/Time, Gefahr einzeln mit vollständiger Anzahl | gleiche IDs/Anzahlen/Entfernung, keine neu erfundene Gefahr |
| P0-03 | Unveränderte amtliche Geometrie, Coverage und Radien | Quell-Hash und Pixel-/Vektortests, keine Verdeckung |
| P0-04 | Fehlende/teilweise/no-data, fehlender Typ/Geometrie/DEM | keine Fiktion als Live, kein Provider-Abruf, unveränderte Fachinformationen, ehrlicher Fallback |
| P0-05 | Keine privaten Inhalte oder unlizenzierte Assets | überprüfte Diffs, Lizenzen, kein Historieschreiben |
| ATM8-01 | 10 Profile in vier Blickwinkeln; Hero gleiche Daten/Seed/Kamera 0.7/0.8 | echte Rendervergleiche, Macro-Meso-Mikro, dunkle aber lesbare Details |
| ATM8-02 | 6 Lichtstimmungen, Kameradrehung, Volumenbasis, lokale Schatten | Tages-/Nachtvergleich, konsistentes Licht, kein Black Crush |
| MOT8-01 | 3 Animationsverfahren A/B bei gleicher Auflösung/Seed, mindestens 2 sichtbare Überarbeitungen | Vergleichsfotos/Filme, Messwerte, begründete Auswahl |
| MOT8-02 | 30 s fixierte Input-Geometrie, 0/10/20/30s | sichtbar subtile Formänderung, Quell-Hash/Anker unverändert, keine Pixelbewegung der fachlichen Core-Fläche |
| MOT8-03 | Nach 15/30min, 10× Tab/Mode, Static/reduced motion, pause, hidden, offscreen | keine Dauerframes/Listener/RAM-Growth, keine aufgeholten Impulse |
| MOT8-04 | Replay random seek vor/zurück, gleiche Seed/Time, Stilwechsel | identischer Zustands-Hash, rendernahe Vergleichsbilder, kein Ghosting/Flackern |
| MOT8-05 | Stratus/Cirrus/Cumulonimbus bei Eco/Auto/High/Ultra, Mobile and Desktop | Profile unterscheidbar, keine reine uniforme Pulsation, dokumentierte Degradation |
| LGT8-01 | IC explizit, CC mit Zuordnung, CG mit Bodenpunkt, unknown, ohne Wolke | erwartete Effekttypen, unknown/fehlende Zuordnung keine erfundene Verbindung, keine erfundenen Typen |
| LGT8-02 | Intracloud Kanal volumetrisch, Variation Dichte, 4 Winkel | Teilverdeckung und lokaler Lichtschein, niemals Bodenendpunkt |
| LGT8-03 | CC mit zwei zugeordneten Regionen und ohne zweite Zuordnung, CG mit/ohne bestätigten Bodenpunkt | keine fiktive Verbindung, exakte Bodenkoordinate falls vorhanden |
| LGT8-04 | diffuse Wetterleuchten, hohe Ereignisdichte, dedup Style/Context/Replay, reduced motion | keine globalen Blitze, begrenzte Effekte, alle Ereignisse erhalten, keine Live-Replays |
| LGT8-05 | Tag/Nacht, Warnungen + Cluster + FX + Radar | Gefahr bleibt oberste lesbare Information, Legende „illustrativ“ |
| LIT8-01 | Gemeinsames Licht: Tag/Gold/Dämmerung/Nacht/Überzogen + Replay | Wolke/Gelände/Wasser konsistente Richtung; keine falsch zugeschriebene Sonnenzeit |
| LIT8-02 | Horizont+Pitch/Zoom, Platin/Classic, kein Hard Cut | Vergleich bei 0/30/50/65/75°, keine verschwundene Karte |
| PREC8-01 | Präzise/Weich/Interpoliert mit Identitäts-/Alpha-/Extrematest, Loch/Tile/NoData | Kern unverändert in Weich, interpoliert Original-Picking, kein Maskenleck |
| PREC8-02 | Vorhänge an Tag/Nacht bei mehreren Blickwinkeln, keine Daten/Null/Gap | naturalisierte graue Streifen, keine Fake-Intensität, außerhalb Coverage keine Vorhänge |
| TER8-01 | verifiziertes DEM/Quelle, Flachland vs Alpen, 2D Fallback ohne DEM | reale Topografie, no-data/Attribution, keine erfundenen Höhen |
| TER8-02 | Overlay/Polygon/Kreis/Track/Fluss/Picker nach Pitch und 2D/3D | unveränderte Ortslage, Neigungs-/Höhenbezug dokumentiert |
| HYD8-01 | Land/Wassergrenze, verschiedene Lichtzustände, Source fehlt | nur gültige Flächen, dezente optische Reflexion, kein Datenersatz |
| HYD8-02 | Sturmflut mit gültiger/ungültiger amtlicher Basis; Pegel high | richtige exakte Warnlinie, keine rote unbestätigte Strecke |
| UX8-01 | Classic + Storm + Radar + Synoptik + Gefahr + Replay | keine Ersetzung des Originals, echte kombinierbare Modifikation |
| UX8-02 | 320, 360, 390, 430, 768, 1024, 1280, 1920 + Landscape | Karte ohne Überlauf, legible controls/Safe Area, kein Fenster-in-Fenster |
| UX8-03 | 4× native Raster/Canvas inklusive vorheriges Wind-Symbol 3.1× | Inventar Pixel/CSS-Max, kein künstliches Upscale |
| PERF8-01 | 0.7 vs 0.8 statisch/animiert; 1/4/viele Wolken, 50k Blitze, Qualität | Median/p95 CPU/GPU getrennt, fps, RAM/VRAM, Hardware, Auflösung |
| PERF8-02 | 15 und 30min Dauerlast mit Bewegung/Replay, style cycles, context loss, 2 Maps | begrenzte Ressourcen, kein rAF bei Inaktivität; MapLibre Fremdreste separat |
| PERF8-03 | Android/iOS/iPad/Desktop echte GPU und Temperatur/Akku | nur tatsächlich gemessen als belegt, sonst offen |
| DOC8-01 | 10 Konzeptbilder: Soll/Ist und dokumentierte visuelle Iterationen | Vergleichsgalerie, echte Engine-Ausgaben, keine Fotos als Runtime |
| DOC8-02 | API, Changelog, Roadmap, Release, Manifest, Remote/CI | eindeutiger DEV Commit, Rückfall 0.7; kein ACCEPTED |

## Neue Laborszenarien (alte Szenarien bleiben)
X01 Hero Gold (0.7 vs 0.8); X02 30s Living Cloud; X03 Profile in Bewegung; X04 IC; X05 CC; X06 CG; X07 Unknown/diffus; X08 Dunkles Gewitter ohne Ereignis (keine Blitze); X09 hohe Ereignisdichte und reduced motion; X10 Lichtvergleich 6; X11 Vorhang neutral vs Radar; X12 Küstenflachland/Alpen mit echter freigegebener Basemap/DEM oder Offline-Fallback; X13 Wasserlicht und amtliche Basis-Fixture; X14 Storm Time Machine mit Zeitlücke/Prognose; X15 All Layers; X16 Device/Mobile/Safe Area; X17 Context restore und Pause; X18 Langlauf; X19 4× Inventar; X20 A/B Profile und Renderkosten. Permanent Simulation soweit synthetisch, keine Live-Warnungen vortäuschen.
## Pflichtfilme (ohne Musik)
1. 30–60s tatsächliche sanfte Wolkenentwicklung, normal speed, feste Kamera.
2. Dieselbe Wolke Zeitraffer, eindeutig markiert.
3. IC/CC/CG/unknown in vier Szenen, eindeutige Labels und Ereignisbezug; kein willkürliches Flackern.
4. Nachtgewitter mit lokalem Innenleuchten, ruhige Sequenz.
5. Kamerafahrt über Küste mit Relief, optional Wasserreflexion, anschließend Topdown.
6. Kombiniert ATM + Track + Radar + Zeitreise vor/zurück und Lücke.
7. Niederschlagsvergleich Präzise/Weich/Interpoliert und Vorhang.
8. Mobile/Desktop Wechsel, Auto-Qualitätsverhalten.
Alle Filme aus finalem DEV, nicht animierte Konzeptgrafiken, datensparsam kodiert; keine echte Bedrohung suggerieren. Gallery pro Version, Originale erhalten.
