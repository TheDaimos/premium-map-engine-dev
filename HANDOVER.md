# Übergabe · 0.9.2-dev

1. `AGENTS.md` lesen, dann `DEVELOPMENT_STATUS.md`, `ROADMAP.md` und [Abnahmematrix](docs/ABNAHME_0.9.2.md).
2. Start: `python3 -m http.server 8080` → `/lab/` und `/lab/einbettung.html`. Parameter: `scenario` (A–V nach Namen, `w01`–`w20`, `x01`–`x20`, `y01`–`y12`, `z01`–`z14`), `theme`, `base=openfreemap`, `quality`, `still=1` (ruhiges Bild), `flash=0.05` (eingefrorener Blitz), `embed=1` (ohne Steuerung), `nogl=1` (Ersatzkarte), `nodem=1` (ohne Höhenquelle).
3. Prüfen: `node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs`, dann `tests/browser/{smoke,engine,visual,nextgen,cinematic,refine,celestial,real,embed,images}.py`. Nach gewollten Bildänderungen `visual.py --write` und die Änderung ansehen. Dauerlauf: `tests/bench/soak.py 15 x14`.
4. Cluster nur mit Referenz ändern: `node tests/parity/run.mjs --ref <GewitterRadar> --write`.
5. Neue Fassung des WeatherRouter: `python3 tests/contract/router.py <weather-router-pub>` erzeugt die Prüfantworten neu; danach Unit-Tests und `ausschluss.mjs <GewitterRadar>`.
6. Galerie: `scripts/gallery.py [--only TEXT] [--before <0.8-Arbeitskopie>] [--videos]`, `scripts/konzeptvergleich.py`, dann `gallery-index.py` und `gallery-sheets.py`. Arbeitskopie: `git worktree add ../v080 4ee8028`. Bilder und Filme zu 0.9.1: `scripts/gallery-refine.py --before <0.9.0-Arbeitskopie> [--videos]`, Arbeitskopie `git worktree add ../v090 aacf178`.

**Labor zuerst (Christian, 27.12.2026: Die Bereitstellung dauert zu lange):** Nach Unit-Tests und der betroffenen Prüfreihe sofort pushen, damit das Labor in wenigen Minuten steht. Die vollständigen Prüfreihen laufen danach in der CI; Befunde werden nachgebessert.

## Nächste Schritte
1. **Christians ausdrückliche Abnahme** von 0.9.2-dev. Bis dahin bleibt alles REVIEW.
2. Danach den abgenommenen Commit als geschützte Rückfallreferenz sichern: Zweig `frozen/v0.9.2-dev`, Commit in `DEVELOPMENT_STATUS.md`. Tags kann Claude nicht setzen; den Schreibschutz für den Zweig schaltet Christian in GitHub ein.
3. Danach eigener Auftrag **PME 0.10 DEV**: Pilot mit GewitterRadar auf VM109. Noch nicht begonnen; bis zum Auftrag keine Integration und keine Änderung an VM109, GewitterRadar oder WeatherRouter.
4. Keine Größengrenze für eigenen Code (D-36). Der Paketbau zeigt die Größe nur an.

## Offen für Christian
Abnahme von 0.9.2-dev; Geräteprüfung mit Messwerten (Gerätediagnose), besonders Akku und Wärme mit Sternenhimmel (Z12, Z13). Entschieden am 27.12.2026: Lizenz (D-06), Symbole bleiben in den Anwendungen (D-37), DGM200 im Labor eingebunden (D-38), Cluster als Vorgabe mit bleibender Umschaltung (D-39), Erdblitz bis zum gemeldeten Ort als Vorgabe (D-45).

## Zu wissen
- Bewegtbilder prüfen: `jumpTo` löst sofort `moveend` aus. Für echte Bewegung danach `map.fire('movestart')` senden (siehe `refine.py`).
- `effectPhase` hält beide Blitzmechanismen in einem festen Moment an; dieselbe Zeit ergibt dieselbe Folge.
- Playwright: Ein Aufruf, der die Karte oder eine Funktion zurückgibt, wird serialisiert beziehungsweise ausgeführt. Immer mit `;0` abschließen. Unter strenger CSP nur Funktionen übergeben, keine Ausdrücke.
- MapLibre meldet verbotene Worker nicht: Die Karte wird einfach nie fertig. Frist setzen.
- `getDiagnostics()` darf auch während eines Stilwechsels gerufen werden; dann fehlen einzelne Werte.
- Höhenkacheln: `scripts/dem.py` bereitet SRTM30 vor, `scripts/dem-geotiff.py` erzeugt alle Kacheln ([Aufruf](docs/HOEHENQUELLEN.md#umwandeln)).
- Jede eigene Zeichenebene zwischen Kartenebenen kostet bei 3D-Gelände einen weiteren Satz Zwischentexturen. Eigene Ebenen deshalb gebündelt lassen.
- Fixture-Küsten liegen ab Zoom 9 sichtbar neben der OpenStreetMap-Küste.
- Der Zoom im Original zählt um eins höher als in MapLibre (`clusterZoom`).
- `docs/bilder/<Version>/` enthält die Aufnahmen je Version; ältere Ordner nicht überschreiben.
