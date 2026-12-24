# Architektur

```
Anwendung (WSP, GewitterRadar, Labor)
  │  Daten holen (WeatherRouter) und bewerten
  ▼
src/adapters      Formumwandlung, keine Abrufe, keine Bewertung
  ▼
src/core          contract · engine · layer-manager · timeline · geo
  ▼
src/layers        ein Modul je Darstellungsart
src/styles        Themen + Stilerzeugung
  ▼
MapLibre GL JS    wird von außen übergeben
```

## Slots (Zeichenreihenfolge von unten)
Straßen (nur OpenFreeMap) → `field` Niederschlag, Wolken → Gewässer und Küstenlinie → `area` Warnflächen → `hydro` (frei) → **Verwaltungsgrenzen** → `boundary` Ringzahlen → Ortsnamen → `ring` Ringe, Zugrichtung → `hazard` bestätigte Abschnitte → `point` → `label` Warnbeschriftungen, „Keine Daten“.

Bei Platzmangel gewinnt die höher liegende Ebene: Ortsnamen weichen Fachsymbolen. Eine einzelne Ebene kann per `slot` von ihrem Layertyp abweichen (`layers/base.js`).

## Lebenszyklus
`createPremiumMap` → `ready` → Layer anlegen/aktualisieren → `destroy()`. Aufrufe vor `ready` werden eingereiht. Ein Stilwechsel baut nur die Kartenebenen neu auf; Daten, Sichtbarkeit, Deckkraft, Reihenfolge und Kamera bleiben.

## Grundkarten
- `openfreemap`: eigene Stile auf Vektorkacheln, mit Straßen, Landkreisen (admin_level 6), Kachel-Schriften.
- `offline`: Natural Earth. Ohne Straßen und Landkreise, Ortsnamen als gezeichnete Kartensymbole. Für Labor, Tests und als Rückfall.

## Noch offen
- Kein echter Geländerelief-Layer (Aurora Color unterscheidet Land/Wasser/Vegetation nur farblich).
- Temperaturfelder, Isobaren, Fronten: nicht begonnen (PME-017/018).
- Earth 3D: FUTURE. Der Vertrag enthält keine MapLibre-Typen, damit ein Globus-Renderer dahinter passt.
