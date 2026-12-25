# Übergabe · 0.7.0-dev

1. `AGENTS.md` lesen, dann `DEVELOPMENT_STATUS.md`, `ROADMAP.md` und [Abnahmematrix](docs/ABNAHME_0.7.md).
2. Start: `python3 -m http.server 8080` → `/lab/`. Parameter: `scenario` (A–V nach Namen, `w01`–`w20`), `theme`, `base=openfreemap`, `quality`, `still=1` (ruhiges Bild), `flash=0.05` (eingefrorener Blitz), `embed=1` (ohne Steuerung), `nogl=1` (Ersatzkarte).
3. Prüfen: `node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs`, dann `tests/browser/{smoke,engine,visual,nextgen}.py`. Nach gewollten Bildänderungen `visual.py --write` und die Änderung ansehen. Dauerlauf: `tests/bench/soak.py 15`.
4. Cluster nur mit Referenz ändern: `node tests/parity/run.mjs --ref <GewitterRadar> --write`.
5. Galerie: `scripts/gallery.py [--only TEXT] [--before <0.6-Arbeitskopie>] [--videos]`, `scripts/varianten.py <0.6-Arbeitskopie>`, `scripts/konzeptvergleich.py`, dann `gallery-index.py` und `gallery-sheets.py`. Arbeitskopie: `git worktree add ../v060 486181a`.

## Nächste Schritte
1. Christians Sicht- und Geräteprüfung (Liste in `DEVELOPMENT_STATUS.md`), danach gemeinsame DEV-Abnahme.
2. Datenquellen klären: Druckfeld auf Meereshöhe, Fronten mit Zugseite, Radar in mm/h.
3. Erst nach eigener Freigabe: Einbindung in GewitterRadar oder WSP.

## Offen für Christian
Lizenz D-06 (davon hängt D-12 ab), Freigabe der Original-Premiumgrafiken für das öffentliche Repository.

## Zu wissen
- Playwright: Ein Aufruf, der die Karte oder eine Funktion zurückgibt, wird serialisiert beziehungsweise ausgeführt. Immer mit `;0` abschließen.
- Fixture-Küsten liegen ab Zoom 9 sichtbar neben der OpenStreetMap-Küste.
- Der Zoom im Original zählt um eins höher als in MapLibre (`clusterZoom`).
- `docs/bilder/<Version>/` enthält die Aufnahmen je Version; ältere Ordner nicht überschreiben.
