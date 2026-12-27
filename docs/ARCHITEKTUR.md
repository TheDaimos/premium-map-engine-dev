# Architektur

Dieses Dokument beschreibt die Engine. Integration, Versionspool, Profile und Diagnose: [PLATTFORM.md](PLATTFORM.md). Die Engine kennt die Plattform nicht.

```
Anwendung (WSP, GewitterRadar, Labor)
  │  Daten holen (WeatherRouter) und bewerten
  ▼
src/adapters      router.js: Antworten des WeatherRouter; index.js: GewitterRadar, Weather Station. Keine Abrufe, keine Bewertung
  ▼
src/core          contract · engine · layer-manager · lighting · timeline · time-machine · geo · details
src/views         Ansichtsprofile, Fähigkeiten (nur Sichtbarkeit und Optionen)
  ▼
src/lightning     Cluster-Engine: Profile, Gruppierung, Identität (reine Rechnung) + Zeichner
src/layers        ein Modul je Darstellungsart
src/synoptic      Vertrag, Isolinien, Frontsymbole, Windfiedern (reine Rechnung)
src/fallback      Ersatzkarte ohne WebGL
src/ui            Ansichtsleiste, Zeitleiste, Vorschaubilder, Schalterblock, Verlaufsbild, Datenstand (DOM-Bausteine, freiwillig)
src/fx            WebGL-Helfer, Wolkenkörper, Wolkenbewegung, Blitzkanal, Blitzfolge, Rauschen, Qualität, Aktivität
src/styles        Themen + Stilerzeugung
  ▼
MapLibre GL JS    wird von außen übergeben
```

## Blitze: getrennte Aufgaben
| Aufgabe | Modul |
|---|---|
| A gelieferte Daten einlesen | `lightning/cluster-engine.js` (`readStrikes`) |
| B Gruppierung, Identität | `cluster-engine.js`, `cluster-identity.js`, Regeln in `cluster-profiles.js` |
| C Zeichnung | `cluster-renderer.js`, `strike-renderer.js`, `marker-layer.js` |
| D Wahl der Erscheinung und Verlauf | `lightning/strike-effects.js` (reine Rechnung) |
| D Effekt zeichnen, Reihenfolge | `fx/bolt.js`, `fx/flash-queue.js` |
| E Bedienung | Anwendung, über die Cluster-API der Karte |

## Zeichenhierarchie (von unten)
| Slot | Inhalt | Art |
|---|---|---|
| – | Grundkarte, Wasserglanz, Schummerung, Nachtschleier, Aura der Radien, Himmel und Dunst | Orientierung |
| `field` | Niederschlag als Raster oder Radarkacheln | Information |
| `tint` | Füllung und Muster der Warnflächen | Information |
| – | Gewässer, Küstenlinie, Verwaltungsgrenzen | Orientierung |
| `boundary` | Ringzahlen, dann Ortsnamen | Orientierung |
| `atmosphere` | Wolken, Vorhänge | **Darstellung** |
| `flash` | räumliche Blitze | **Darstellung** |
| `area` | Konturen der Warnflächen | Information |
| `hydro` | Isobaren, Windfiedern | Information |
| `ring` | Beobachtungs-, Gewitter-, Gefahrenradius, Zugrichtung | Information |
| `hazard` | bestätigte Gewässerabschnitte, Fronten | Information |
| `point` | Messpunkte, Pegel, Wind, Zugbahnen | Information |
| `cluster` | Cluster, darüber Einzelblitze | Information |
| `selected` | ausgewählte Warnung oder Abschnitt | Information |
| `label` | Warnbeschriftung, „Keine Daten“ | Information |
| HTML | Standortmarker, Bedienung | |

**Warum die Warnfüllung unter den Wolken liegt:** Über den Wolken färbte sie diese rot; eine Wolke sah dann wie eine Warnstufe aus. Die Kontur bleibt immer über den Wolken.

Bei Platzmangel gewinnt die höher liegende Ebene: Ortsnamen weichen Fachsymbolen und Clustern. Eine einzelne Ebene kann per `slot` von ihrem Layertyp abweichen (`layers/base.js`).

## WebGL-Vertrag
Geprüft gegen MapLibre GL JS 6.6.0: Nach eigenen Ebenen markiert MapLibre seinen Zustand als ungültig (`context.setDirty`), verfolgt aber Scissor, 3D-Texturen und die Pufferbindung nicht. Deshalb laufen alle eigenen Aufrufe in `guard()` (`fx/gl.js`), das den vollständigen Zustand sichert und zurückgibt. `createPool()` gibt Objekte auch nach einem Shaderfehler frei.

- **Gemeinsamer Bestand:** `shared()` hält Programme, Rauschen und Wolkenkörper je Grafikkontext. Ein Stilwechsel übersetzt und lädt nichts neu; ungenutzte Texturen verschwinden nach acht Sekunden.
- **Rahmen eigener Ebenen:** `customLayer()` übernimmt Aufbau beim ersten Zeichnen, geschützten Zustand und Abbau für Wolken, Wasser, Himmel, Aura, Blitze und Cluster.
- **Kontextverlust:** MapLibre kann eigene Ebenen nicht wiederherstellen; die Engine baut Stil und Ebenen aus dem Speicher neu auf (Ereignis `context`: `lost`, `restored`).
- **Stilwechsel:** MapLibre ruft `onRemove` eigener Ebenen dabei nicht auf. Die Engine entfernt sie vorher selbst; bis 0.5.0-dev blieben bei jedem Wechsel GPU-Objekte liegen.

## Wolken
1. `fx/cloud-volume.js` baut aus Profil und Kennung einen Verbund von Quellkörpern und rechnet daraus im Worker ein Volumen: Abstand zur Oberfläche, Besonnung, Himmelslicht, Faserigkeit. Reines Rechnen, in Node getestet, bitgleich wiederholbar. Vorrat: 24 Volumen je Seite.
2. `layers/cloud-shader.js` verfolgt den Sehstrahl, überspringt leeren Raum mithilfe des Abstandsfelds und ergänzt Feinstruktur, Streuung, Vorhang, Bodenschatten und Blitzlicht.
3. `fx/cloud-motion.js` liefert ein grobes Verformungsfeld (28×28×16) aus 37 festen Loben je Wolke; der Shader verschiebt damit nur seine Lesestelle. Je Loben steht die Wirkung fest, zeitlich ändern sich wenige Zahlen. Das Volumen wird nie neu gerechnet. Basis und Rand ruhen.
4. `layers/clouds.js` mittelt bei ruhender Kamera wenige leicht versetzte Bilder. Das Ergebnis hängt nur von Kamera, Daten und Licht ab.
   **Bewegte Kamera** (`fx/steady.js`, seit 0.9.1): Das zuletzt gezeigte Bild wird über die mittlere Tiefe je Bildpunkt lagerichtig in die neue Ansicht übernommen und mit dem neuen, sparsameren Rohbild verrechnet, in voller Auflösung. Was nicht mehr zur Umgebung passt, wird begrenzt: keine Geisterbilder. Nach dem Anhalten löst das sauber gemittelte Standbild das Bewegtbild weich ab und bleibt allein übrig. Neue Daten bei ruhender Kamera blenden ebenso über. Große Kamerasprünge beginnen neu.
5. **Blitzlicht** hat eine eigene Shaderfassung und ein eigenes Bild in halber Auflösung. Es wird je Ereignis höchstens dreimal gerechnet und danach nur gedimmt; die ruhende Wolke bleibt unangetastet. Der Kanal prüft seine Verdeckung im selben Volumen.

Beim Lichtwechsel bleibt der alte Körper stehen, bis der neue fertig ist.

## Licht, Gelände, Wasser
- `core/lighting.js` liefert **einen** Zustand (Richtung, Farben, Himmel, Dunst, Schleier) mit Herkunft `caller` oder `style`. Zwischen den Stimmungen wird nach Sonnenhöhe stetig überblendet.
- `layers/horizon.js` zeichnet Himmelsverlauf und Dunst aus derselben Formel, unter allen Wetterdaten.

**Celestial Engine** (`src/celestial/`, seit 0.9.2)
| Datei | Aufgabe |
|---|---|
| `index.js` | einzige Schnittstelle: Schalter, Regel je Ansicht, Bild für den Zeichner, Auskunft mit Herkunft |
| `ephemeris.js`, `planets.js` | Berechnung von Sonne, Mond, Finsternis, Planeten |
| `bodies.js`, `star-field.js`, `star-data.js` | Ort im Bild: gestauchte Höhen, verkleinerte Sternbilder |
| `meteors.js` | Sternschnuppen: echte Ströme, erfundene Bahnen |
| `renderer.js`, `star-layer.js` | Zeichnung, eingebettet in die Horizontebene |

Eingaben sind nur Zeit, Ort, Lichtstil, Ansicht, Schalter und auf Wunsch Mondbilder. Die Engine liest keine Wetterdaten und schreibt nichts zurück. Das Licht der Szene bleibt in `core/lighting.js`; es gilt auch bei leerem Himmel.
- `layers/water.js` liest die eben gezeichnete Grundkarte und legt Spiegelung nur auf deren Wasserfarbe. Bei stehender Kamera wird das Ergebnis einmal gerechnet und danach kopiert.
- **Gelände:** MapLibre `raster-dem` mit `setTerrain`. Flächen, Linien und Raster legt MapLibre selbst auf das Gelände. Eigene Ebenen fragen die Höhe ab (`groundZ`): Cluster, Blitze, Bodenpunkte, Wolkengebiet. Die Aura nimmt die Höhe des Standorts. Jede eigene Ebene zwischen Kartenebenen kostet bei Gelände einen weiteren Texturensatz; deshalb liegen sie gebündelt.

## Radarkacheln
`layers/radar-tiles.js` meldet bei MapLibre das Protokoll `pme-radar://` an. MapLibre fragt eine Kachel an, PME holt die Originalkacheln über die Ladefunktion der Anwendung und setzt sie zusammen: vorderste Quelle zuerst, Ausschlüsse und Messmaske je Bildpunkt, Saum über den Kachelrand hinweg. Das Bild bleibt stehen, bis das neue fertig ist. Vorrat: 96 Originalkacheln je Ebene.

## Zeit
`core/time-machine.js` entscheidet, welches Bild zu einem Zeitpunkt gilt; `core/timeline.js` spielt ab. Ein Bild gilt höchstens `maxAgeMs` lang weiter, danach ist Lücke. `asOf` verbirgt alles, was später empfangen oder gerechnet wurde. Die Kamera gehört nie zum Zeitzustand.

## Lebenszyklus
`createPremiumMap` → `ready` → Layer anlegen/aktualisieren → `destroy()`. Aufrufe vor `ready` werden eingereiht. Ein Stilwechsel baut nur die Kartenebenen neu auf; Daten, Sichtbarkeit, Deckkraft, Reihenfolge und Kamera bleiben.

## Grundkarten
- `openfreemap`: eigene Stile auf Vektorkacheln, mit Straßen, Landkreisen (admin_level 6, vom Kacheldienst erst ab Zoom 9), Kachel-Schriften.
- `offline`: Natural Earth, weltweit vereinfacht und im Detailgebiet Mitteleuropa genau. Ohne Straßen und Landkreise, Ortsnamen als gezeichnete Kartensymbole. Für Labor, Tests und als Rückfall.

## Noch offen
- Ohne Höhenquelle gilt die Schummerung aus Natural Earth, nur für Europa und nur für den Überblick; ab Zoom 7 blendet sie aus.
- Die Höhen im Labor sind grob (rund 900 m, feinere Quellen: [HOEHENQUELLEN.md](HOEHENQUELLEN.md)) und reichen von 3° bis 17° Ost, 44° bis 57° Nord.
- Globusansicht wird von den eigenen WebGL-Ebenen nicht unterstützt.
- Earth 3D: FUTURE. Der Vertrag enthält keine MapLibre-Typen, damit ein Globus-Renderer dahinter passt.
