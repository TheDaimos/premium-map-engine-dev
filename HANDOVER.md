# Übergabe · 0.6.0-dev

1. `AGENTS.md` lesen, dann `DEVELOPMENT_STATUS.md` und `ROADMAP.md`.
2. Start: `python3 -m http.server 8080` → `/lab/`. Parameter: `scenario`, `theme`, `base=openfreemap`, `quality`, `still=1` (ruhiges Bild), `flash=0.05` (eingefrorener Blitz), `embed=1` (ohne Steuerung).
3. Prüfen: `node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs`, dann `tests/browser/{smoke,engine,visual}.py`. Nach gewollten Bildänderungen `visual.py --write` und die Änderung ansehen.
4. Cluster nur mit Referenz ändern: `node tests/parity/run.mjs --ref <GewitterRadar> --write`.
5. Galerie: `python3 scripts/gallery.py [--only TEXT] [--videos]`, danach `python3 scripts/gallery-index.py` und `python3 scripts/gallery-sheets.py`.

## Nächste Schritte
1. Christians Sicht- und Geräteprüfung (Liste in `DEVELOPMENT_STATUS.md`).
2. Kacheltyp für DWD-/OPERA-Radar.
3. Pegel-Ganglinie, Temperatur, Isobaren, Fronten.
4. Shadow-DOM-Prüfung, dann Integration in einem eigenen, freigegebenen Auftrag.

## Offen für Christian
Lizenz D-06 (davon hängt D-12 ab), Freigabe der Original-Premiumgrafiken für das öffentliche Repository.

## Zu wissen
- Fixture-Küsten liegen ab Zoom 9 sichtbar neben der OpenStreetMap-Küste.
- Der Zoom im Original zählt um eins höher als in MapLibre (`clusterZoom`).
- `docs/bilder/<Version>/` enthält die Aufnahmen je Version; die Bilder von 0.5.0 stehen in den Vorher/Nachher-Vergleichen und in Commit `0ac44e5`.
