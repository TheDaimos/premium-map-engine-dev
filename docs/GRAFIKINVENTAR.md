# Grafikinventar

Die Bibliothek enthält **keine Rastergrafiken**; alles wird zur Laufzeit gezeichnet (`docs/bilder/` enthält nur Prüfbilder):

| Element | Art | Auflösung | Status |
|---|---|---|---|
| Standortmarker (mit Puls), Ringe | CSS / Vektor | frei | vorläufig, ersetzt nicht den Premium-Marker |
| Blitz-, Pegel-, Messpunkt-, Windsymbole, Beschriftungsschilder | Canvas (`layers/icons.js`) | 4× | vorläufig |
| Warnschraffuren | Code, 128 px für 32 CSS-px | 4× | vorläufig |
| Volumenwolken | WebGL2-Raymarching, 3D-Rauschen 64³ (`fx/noise3d.js`) | 0,4–0,9× der CSS-Auflösung | experimentell |
| 3D-Blitze | WebGL2-Bänder, Zufallsverzweigung (`fx/bolt.js`) | Bildschirmauflösung | experimentell |
| Niederschlagsbild | Datenraster, hochgetastet | fachliche Auflösung = Quellraster | – |

**Nicht übernommen** (Freigabe für das öffentliche Repo offen): Premium-Standortmarker, Wetterembleme, Chevron, Close-X, Info-i, Eye-Icon, GewitterRadar-Blitzgrafik, CK-Logo. Anwendungen sollen sie über ein eigenes Grafikpaket einbringen (Schnittstelle: TODO).
