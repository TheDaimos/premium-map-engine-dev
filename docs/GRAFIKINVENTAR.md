# Grafikinventar

Es liegen **keine Rastergrafiken** im Repository. Alles wird zur Laufzeit gezeichnet:

| Element | Art | Auflösung | Status |
|---|---|---|---|
| Standortmarker, Ringe | CSS / Vektor | frei | vorläufig, ersetzt nicht den Premium-Marker |
| Warnschraffuren | Code, 128 px für 32 CSS-px | 4× | vorläufig |
| Windpfeil | Canvas, 96 px für 24 CSS-px (bei Skalierung 1,7: ~2,4×) | unter 4× bei Sturmpfeilen | offen |
| Niederschlagsbild | Datenraster, hochgetastet | fachliche Auflösung = Quellraster | – |

**Nicht übernommen** (Freigabe für das öffentliche Repo offen): Premium-Standortmarker, Wetterembleme, Chevron, Close-X, Info-i, Eye-Icon, GewitterRadar-Blitzgrafik, CK-Logo. Anwendungen sollen sie über ein eigenes Grafikpaket einbringen (Schnittstelle: TODO).
