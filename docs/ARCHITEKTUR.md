# Architektur

```
Anwendung (WSP, GewitterRadar, Labor)
  │  Daten holen (WeatherRouter) und bewerten
  ▼
src/adapters      Formumwandlung, keine Abrufe, keine Bewertung
  ▼
src/core          contract · engine · layer-manager · timeline · time-machine · geo · details
src/views         Ansichtsprofile, Fähigkeiten, Einbettungsprofile (nur Sichtbarkeit und Optionen)
  ▼
src/lightning     Cluster-Engine: Profile, Gruppierung, Identität (reine Rechnung) + Zeichner
src/layers        ein Modul je Darstellungsart
src/synoptic      Vertrag, Isolinien, Frontsymbole, Windfiedern (reine Rechnung)
src/fallback      Ersatzkarte ohne WebGL
src/ui            Ansichtsleiste, Zeitleiste, Vorschaubilder (DOM-Bausteine, freiwillig)
src/fx            WebGL-Helfer, Wolkenkörper, Blitzkanal, Blitzfolge, Rauschen, Qualität, Aktivität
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
| D atmosphärischer Effekt | `fx/bolt.js`, `fx/flash-queue.js` |
| E Bedienung | Anwendung, über die Cluster-API der Karte |

## Zeichenhierarchie (von unten)
| Slot | Inhalt | Art |
|---|---|---|
| – | Grundkarte, Aura der Radien, Nachtschleier | Orientierung |
| `field` | Niederschlag | Information |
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

- **Kontextverlust:** MapLibre kann eigene Ebenen nicht wiederherstellen; die Engine baut Stil und Ebenen aus dem Speicher neu auf (Ereignis `context`: `lost`, `restored`).
- **Stilwechsel:** MapLibre ruft `onRemove` eigener Ebenen dabei nicht auf. Die Engine entfernt sie vorher selbst; bis 0.5.0-dev blieben bei jedem Wechsel GPU-Objekte liegen.

## Wolken
1. `fx/cloud-volume.js` baut aus Profil und Kennung einen Verbund von Quellkörpern und rechnet daraus im Worker ein Volumen: Abstand zur Oberfläche, Besonnung, Himmelslicht, Faserigkeit. Reines Rechnen, in Node getestet, bitgleich wiederholbar. Vorrat: 24 Volumen je Seite.
2. `layers/cloud-shader.js` verfolgt den Sehstrahl, überspringt leeren Raum mithilfe des Abstandsfelds und ergänzt Feinstruktur, Streuung, Vorhang, Bodenschatten und Blitzlicht.
3. `layers/clouds.js` mittelt bei ruhender Kamera wenige leicht versetzte Bilder. Jede Änderung an Kamera, Daten, Licht oder Blitz beginnt neu, daher kein Nachziehen.

Beim Lichtwechsel bleibt der alte Körper stehen, bis der neue fertig ist.

## Zeit
`core/time-machine.js` entscheidet, welches Bild zu einem Zeitpunkt gilt; `core/timeline.js` spielt ab. Ein Bild gilt höchstens `maxAgeMs` lang weiter, danach ist Lücke. `asOf` verbirgt alles, was später empfangen oder gerechnet wurde. Die Kamera gehört nie zum Zeitzustand.

## Lebenszyklus
`createPremiumMap` → `ready` → Layer anlegen/aktualisieren → `destroy()`. Aufrufe vor `ready` werden eingereiht. Ein Stilwechsel baut nur die Kartenebenen neu auf; Daten, Sichtbarkeit, Deckkraft, Reihenfolge und Kamera bleiben.

## Grundkarten
- `openfreemap`: eigene Stile auf Vektorkacheln, mit Straßen, Landkreisen (admin_level 6, vom Kacheldienst erst ab Zoom 9), Kachel-Schriften.
- `offline`: Natural Earth, weltweit vereinfacht und im Detailgebiet Mitteleuropa genau. Ohne Straßen und Landkreise, Ortsnamen als gezeichnete Kartensymbole. Für Labor, Tests und als Rückfall.

## Noch offen
- Die Geländeschummerung gilt nur für Europa und ist für den Überblick gedacht (rund 55 Bildpunkte je Grad); ab Zoom 7 blendet sie aus.
- Shadow DOM ungeprüft; Globusansicht wird von den eigenen WebGL-Ebenen nicht unterstützt.
- Earth 3D: FUTURE. Der Vertrag enthält keine MapLibre-Typen, damit ein Globus-Renderer dahinter passt.
