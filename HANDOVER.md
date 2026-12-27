# Übergabe · 0.9.0-dev

1. `AGENTS.md` lesen, dann `DEVELOPMENT_STATUS.md`, `ROADMAP.md` und [Abnahmematrix](docs/ABNAHME_0.9.md).
2. Start: `python3 -m http.server 8080` → `/lab/` und `/lab/einbettung.html`. Parameter: `scenario` (A–V nach Namen, `w01`–`w20`, `x01`–`x20`, `y01`–`y12`), `theme`, `base=openfreemap`, `quality`, `still=1` (ruhiges Bild), `flash=0.05` (eingefrorener Blitz), `embed=1` (ohne Steuerung), `nogl=1` (Ersatzkarte), `nodem=1` (ohne Höhenquelle).
3. Prüfen: `node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs`, dann `tests/browser/{smoke,engine,visual,nextgen,cinematic,real,embed,images}.py`. Nach gewollten Bildänderungen `visual.py --write` und die Änderung ansehen. Dauerlauf: `tests/bench/soak.py 15 x14`.
4. Cluster nur mit Referenz ändern: `node tests/parity/run.mjs --ref <GewitterRadar> --write`.
5. Neue Fassung des WeatherRouter: `python3 tests/contract/router.py <weather-router-pub>` erzeugt die Prüfantworten neu; danach Unit-Tests und `ausschluss.mjs <GewitterRadar>`.
6. Galerie: `scripts/gallery.py [--only TEXT] [--before <0.8-Arbeitskopie>] [--videos]`, `scripts/konzeptvergleich.py`, dann `gallery-index.py` und `gallery-sheets.py`. Arbeitskopie: `git worktree add ../v080 4ee8028`.

## Nächste Schritte
1. Christians Sicht- und Geräteprüfung, danach gemeinsame DEV-Abnahme von 0.8 und 0.9.
2. Erst nach eigener Freigabe: erste Einbindung hinter einer Einstellung, am einfachsten Warnungen und Radar in Weather Station.
3. Budget: eigener Code knapp unter 400 kB. Vor weiteren Funktionen Umfang oder Grenze gemeinsam festlegen.

## Offen für Christian
Lizenz D-06 (davon hängt D-12 ab), Freigabe der Original-Premiumgrafiken für das öffentliche Repository, Wahl der Höhenquelle ([Vorschlag](docs/HOEHENQUELLEN.md)).

## Zu wissen
- Playwright: Ein Aufruf, der die Karte oder eine Funktion zurückgibt, wird serialisiert beziehungsweise ausgeführt. Immer mit `;0` abschließen. Unter strenger CSP nur Funktionen übergeben, keine Ausdrücke.
- MapLibre meldet verbotene Worker nicht: Die Karte wird einfach nie fertig. Frist setzen.
- `getDiagnostics()` darf auch während eines Stilwechsels gerufen werden; dann fehlen einzelne Werte.
- Höhenkacheln: `scripts/dem.py` (SRTM30, Labor), `scripts/dem-geotiff.py` (feinere Quellen).
- Jede eigene Zeichenebene zwischen Kartenebenen kostet bei 3D-Gelände einen weiteren Satz Zwischentexturen. Eigene Ebenen deshalb gebündelt lassen.
- Fixture-Küsten liegen ab Zoom 9 sichtbar neben der OpenStreetMap-Küste.
- Der Zoom im Original zählt um eins höher als in MapLibre (`clusterZoom`).
- `docs/bilder/<Version>/` enthält die Aufnahmen je Version; ältere Ordner nicht überschreiben.
