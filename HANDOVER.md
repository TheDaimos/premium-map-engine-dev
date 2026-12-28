# Übergabe und Fortsetzungsjournal · 0.10.2-dev

1. `AGENTS.md` lesen, dann `DEVELOPMENT_STATUS.md`, `ROADMAP.md` und [Abnahmematrix](docs/ABNAHME_0.10.md), für die Plattform [docs/PLATTFORM.md](docs/PLATTFORM.md).
2. Start: `python3 -m http.server 8080` → `/lab/` und `/lab/einbettung.html`. Parameter: `scenario` (A–V nach Namen, `w01`–`w20`, `x01`–`x20`, `y01`–`y12`, `z01`–`z14`), `theme`, `base=openfreemap`, `quality`, `still=1` (ruhiges Bild), `flash=0.05` (eingefrorener Blitz), `embed=1` (ohne Steuerung), `nogl=1` (Ersatzkarte), `nodem=1` (ohne Höhenquelle).
3. Prüfen: `node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs`, dann `tests/browser/{smoke,engine,visual,nextgen,cinematic,refine,celestial,real,embed,images,plattform}.py`. Nach gewollten Bildänderungen `visual.py --write` und die Änderung ansehen. Dauerlauf: `tests/bench/soak.py 15 x14`.
4. Cluster nur mit Referenz ändern: `node tests/parity/run.mjs --ref <GewitterRadar> --write`.
5. Neue Fassung des WeatherRouter: `python3 tests/contract/router.py <weather-router-pub>` erzeugt die Prüfantworten neu; danach Unit-Tests und `ausschluss.mjs <GewitterRadar>`.
6. Galerie: `scripts/gallery.py [--only TEXT] [--before <0.8-Arbeitskopie>] [--videos]`, `scripts/konzeptvergleich.py`, dann `gallery-index.py` und `gallery-sheets.py`. Arbeitskopie: `git worktree add ../v080 4ee8028`. Bilder und Filme zu 0.9.1: `scripts/gallery-refine.py --before <0.9.0-Arbeitskopie> [--videos]`, Arbeitskopie `git worktree add ../v090 aacf178`.

## Plattform bauen und prüfen
```bash
python3 scripts/build_platform.py --publish   # Verbünde, Prüfsummen, Integration, dist/
python3 scripts/platform_vectors.py           # gemeinsame Prüffälle
node --test tests/platform/*.test.mjs
uv pip install -r tests/ha/requirements.txt   # Python 3.14, eigene Umgebung
(cd tests/ha && python -m pytest .)
python tests/ha/live.py --shots shots/ha      # echtes Home Assistant mit Browser; --record erneuert die Vorschau im Labor
python tests/ha/wsp.py <Wetterstation> --shots shots/wsp   # beide Projekte zusammen; --labor nur Laboratory, --von <alte Fassung> nur Aktualisierung
python3 scripts/site_platform.py              # pme/ für den Prüfstand im Labor
```

## Journal
| Wann | Was |
|---|---|
| 27.12.2026 22:38 | Auftrag 0.10; Zweig `frozen/v0.9.2-dev` an `9495a7e` |
| 27.12.2026 23:13 | Christian: aktueller Stand von GewitterRadar ist 4.14 DEV; Verträge, Tests und Konzept darauf umgestellt (D-59) |
| 28.12.2026 | Auslieferung über DRA V2, Zweig `PME-0.10.xx` (D-60) |
| 28.12.2026 09:55 | Auftrag PME-01; 0.10.0 läuft laut Christian auf VM109. Rückfall `frozen/v0.10.0-dev`, Wetterstation neue Linie `WSP-3.9.xx` ab `182ba4a` |
| 28.12.2026 | Laboratory, A/B-Vergleich, Kartenschnittstelle der Wetterstation, Diagnose, gemeinsamer Prüfstand; Status REVIEW |
| 27.12.2026, nachts | Integration, Verwaltung, Labor, Prüfungen, Dokumente fertig; Status REVIEW |

**Labor zuerst (Christian, 27.12.2026: Die Bereitstellung dauert zu lange):** Nach Unit-Tests und der betroffenen Prüfreihe sofort pushen, damit das Labor in wenigen Minuten steht. Die vollständigen Prüfreihen laufen danach in der CI; Befunde werden nachgebessert.

## Nächste Schritte
1. **Christian:** [Sichtprüfung auf VM109](docs/ABNAHMEANLEITUNG_VM109.md) mit 0.10.2-dev und Weather Station Premium 3.9.0.
2. Befunde daraus beheben. Danach mit eigenem Auftrag: Warnungscenter der Wetterstation als zweite Ansicht, dann Pilot GewitterRadar nach [Konzept](docs/KONZEPT_GEWITTERRADAR.md).
3. **Christian:** Schreibschutz für `frozen/*` in GitHub einschalten (Settings → Rules); ausdrückliche Abnahme von 0.9.2-dev und der STABLE-Profile.
4. Anbindung des Exports an Export2Git und die DEV Tools.

## Offen für Christian
Sichtprüfung PME-01 auf VM109; Abnahme von 0.9.2-dev; Geräteprüfung mit Messwerten.

## Zu wissen
- Prüfdateien nie wie ein Python-Standardmodul nennen (`platform.py` legte die ganze CI lahm).
- HTTP-Adressen und WebSocket-Befehle lassen sich in Home Assistant nicht abmelden; nach dem Entladen antworten sie `pme.unavailable`.
- Die Testbibliothek ersetzt den Speicher durch eine Attrappe, sobald `hass_ws_client` im Spiel ist; `tests/ha/conftest.py` schaltet das ab.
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
