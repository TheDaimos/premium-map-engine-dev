# Übergabe und Fortsetzungsjournal · 0.11.10-dev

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
(cd tests/ha && python gesten.py --shots ../../shots/gesten)   # Gestenmessung, Export2Git; GitHub und Finger nachgestellt
python tests/ha/gr.py <GewitterRadar> --leaflet <leaflet 1.9.4>/dist   # GewitterRadar und PME zusammen; --gelaende nur Höhendaten und Gelände (lädt 37 MB von GitHub)
python3 scripts/terrain_manifest.py --check   # Verzeichnis der Höhenkacheln passt zu fixtures/dem
python tests/ha/wsp.py <Wetterstation> --shots shots/wsp   # beide Projekte zusammen; --labor nur Laboratory, --gesten nur Drehen, --von <alte Fassung> nur Aktualisierung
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
| 28.12.2026 12:26 | Auftrag Export2Git, Diagnose, 3-Finger-Joe; Rückfall `frozen/v0.10.2-dev` an `cf081cf`, neue Linie `PME-0.11.xx` |
| 28.12.2026 | 0.11.0-dev: Export2Git, Diagnosevertrag, Gestenmessung; EXP-08 wartet auf die Messung vom Android-Gerät |
| 28.12.2026 16:06 | Christian findet gespeicherte Berichte nicht wieder: App vergibt eigene Namen; 0.11.1-dev lädt vom Server |
| 28.12.2026 16:33 | Christian findet kein Feld für den GitHub-Schlüssel: 0.11.2-dev, Eintrag in der Verwaltung, Zahnrad repariert |
| 28.12.2026 17:11 | Erste echte Messung im Archiv: Phantomfinger bestätigt; 0.11.4-dev mit Schutz im Client (D-70) |
| 28.12.2026 17:58 | Christian: 0.11.3 kaum besser. Zweite Messung zeigt den Screenshot selbst; 0.11.4-dev wertet den Abbruch für alle Finger |
| 28.12.2026 18:40 | Christian: 0.11.4 funktioniert, keine Störungen. Nachher-Messung bestätigt es: 10 Einfinger-Berührungen nach zwei Screenshots, keine dreht oder zoomt |
| 28.12.2026 18:43 | Christian: derselbe Schutz für GewitterRadar, Wetterstation und alle künftigen Anwendungen. Wetterstation 3.9.1 DEV (`3a45e60`) mit Kopie von `touch-guard.js`, Regel in `docs/PLATTFORM.md` |
| 28.12.2026 18:49 | Christian: PME in GewitterRadar einbauen, Kartenengine, Kartenstil und Himmel in den Einstellungen wählbar |
| 28.12.2026 19:43 | Christian gibt den Upload frei: GewitterRadar 4.14.47 DEV auf `feature/v4.14-monitored-areas` (`dc94a3e`), Prüfungen dort grün. Status REVIEW, Geräteprüfung offen |
| 28.12.2026 22:35 | Befund vom Gerät: Windlinien springen jede Sekunde zurück, keine Wolken und Gewitter, Karte langsamer. GewitterRadar 4.14.48 DEV örtlich fertig, Upload wartet auf Christian. `gr.py` prüft jetzt Neuaufbau, Radarlücke, Satellit, Gewitterwolken und Aufleuchten; `--wolken` macht nur Bilder |
| 29.12.2026 02:32 | Christian gibt den Upload frei: GewitterRadar 4.14.48 DEV (`1f4f061`), dort alle Prüfungen grün |
| 29.12.2026 12:53 | Befund vom Gerät: Gewitterwolken sehen gleich aus und entstehen bei jeder Zoomstufe neu. Engine 0.10.2-dev mit sechs Formen, GewitterRadar 4.14.49 DEV mit festen Wolken. `gr.py --zoomreihe` macht die Bilder dazu |
| 29.12.2026 13:40 | Christian gibt den Upload frei: GewitterRadar 4.14.49 DEV (`2f5ef09`) und PME 0.11.5-dev (`a521195`) |
| 29.12.2026 16:12 | Befund: Formen sichtbar verschieden. „Automatisch“ bleibt oft unscharf, „Hohe Qualität“ läuft fast gleich flüssig. Dazu Nachtlicht, Ortsnamen, Gewässernamen: 0.11.6-dev und GewitterRadar 4.14.50 DEV |
| 27.12.2026, nachts | Integration, Verwaltung, Labor, Prüfungen, Dokumente fertig; Status REVIEW |

**Labor zuerst (Christian, 27.12.2026: Die Bereitstellung dauert zu lange):** Nach Unit-Tests und der betroffenen Prüfreihe sofort pushen, damit das Labor in wenigen Minuten steht. Die vollständigen Prüfreihen laufen danach in der CI; Befunde werden nachgebessert.

## Nächste Schritte
1. **Christian:** [Sichtprüfung PME-01](docs/ABNAHMEANLEITUNG_VM109.md) mit 0.10.2-dev und Weather Station Premium 3.9.0.
2. **Christian:** ausdrückliche Abnahme der Behebung von 3-Finger-Joe, wenn gewünscht; restliche Punkte von EXP-12.
3. **Christian entscheidet:** Bekommen die interne Karte der Wetterstation und GewitterRadar denselben Schutz? Beide brauchen dafür einen Auftrag; GewitterRadar benutzt Leaflet und hat eine eigene Lösung.
4. Danach mit eigenem Auftrag: Warnungscenter der Wetterstation, Pilot GewitterRadar nach [Konzept](docs/KONZEPT_GEWITTERRADAR.md).
5. **Christian:** Schreibschutz für `frozen/*` in GitHub (Settings → Rules); Zweig `probe/pme-01` löschen, er diente nur einer Prüfung; Abnahme von 0.9.2-dev und der STABLE-Profile.

## Offen für Christian
Sichtprüfung PME-01 auf VM109; Abnahme von 0.9.2-dev; Geräteprüfung mit Messwerten.

## Zu wissen
- In `page.evaluate` nie die Karte zurückgeben, auch nicht über `stop()` oder `jumpTo()`: Playwright zerlegt sie und braucht dabei mehrere Gigabyte.
- Finger in MapLibre: Horcher müssen am Kartenfeld selbst sitzen. Am Fenster nennt der Browser für Finger im Shadow DOM nur noch dessen Wirt. `getCanvasContainer()` hat keine Höhe, Maße immer von `getCanvas()` nehmen.
- `aiohttp` wiederholt ein abgebrochenes PUT mitunter selbst. Deshalb zählt bei Export2Git nur der Vergleich mit der Git-Prüfsumme.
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
| 29.12.2026 | Auftrag „in PME und GR einbauen“: Höhendaten auf Knopfdruck, Gelände in GR 4.14.51 (D-71). Weather Station baut es im eigenen Chat ein |
| 30.12.2026 18:50 | Christian: Radar lädt mit der Engine kaum (GewitterRadar), mit Leaflet gut; Verdacht gemeinsamer Fehler. Bestätigt: Abbruch je neuem Plan, Vorrat je Ebene, Schraffur für Abgebrochenes. Auftrag „zentral in der PME“ und Prüfung auf unsichtbar Gerechnetes: 0.11.8-dev (D-72); GewitterRadar 4.14.54 lädt nicht mehr doppelt |
| 30.12.2026 21:57 | Entscheidungsvorlage NDK: Christian wählt Variante D (Karte klar, Radar, Wolken, Wind enden bei 2,4×) |
| 30.12.2026 22:38 | Christian: hochladen; Wunsch Rückgängig mit Erinnerungsschatz (letzte zehn Stände), hin und her, „seit wann tritt ein Fehler auf“. CI zu 0.10.5: Gelände durch LOD auf Höhendaten verschoben. 0.11.9-dev / Engine 0.10.6-dev |
| 31.12.2026 01:29 | Christian: DWD-Radar anfangs da, später nur OPERA rund um Deutschland (WSP und GR). Ursache: Vorrat aus 0.10.5 nach Adresse ohne Radarzeit. 0.11.10-dev / Engine 0.10.7-dev, WSP 3.9.10 |
