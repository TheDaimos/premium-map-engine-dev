# Entwicklungsstand · 0.11.10-dev (Engine 0.10.7-dev) · 31.12.2026

**Behoben: DWD-Radar blieb leer**, weil der gemeinsame Kachelvorrat aus 0.10.5 die DWD-Kacheln ohne Radarzeit sortierte. Status REVIEW. Offen: Geräteprüfung durch Christian.

---

# Stand 0.11.9-dev (Engine 0.10.6-dev) · 30.12.2026

**Neu: Erinnerungsschatz** (letzte zehn Stände je Profil, Rückgängig, hin und her) und Gelände wieder exakt. Status REVIEW. Darüber 0.11.8: Radar aus gemeinsamem Vorrat, Sichtbares plus 30 % Rand, Nebel des Krieges Variante D. Offen: Geräteprüfung; Leistung auf dem Telefon kann nur Christian beurteilen.

---

# Stand 0.11.8-dev (Engine 0.10.5-dev) · 30.12.2026

**Radar lädt zuverlässig; Wolken und Wind rechnen nur, was zu sehen ist.** Auslöser: Christians Bilder aus GewitterRadar mit Engine (ab Zoom 7 schraffiert, DWD-Radar fehlt). Status REVIEW. Nachgestellt und behoben mit der echten Engine im Browser (`/tmp`-Stresstest, beschrieben in CHANGELOG). Neu `tests/unit/radar-store.test.mjs`. Offen: Geräteprüfung; Leistung auf dem Telefon kann nur Christian beurteilen.

---

# Stand 0.11.7-dev (Engine 0.10.4-dev) · 29.12.2026

**Neu: Gelände für Anwendungen.** Höhendaten auf Knopfdruck, Schattierung und 3D, erster Nutzer GewitterRadar 4.14.51 DEV. Status REVIEW. Geprüft in echtem Home Assistant samt Download von GitHub (`gr.py --gelaende`, `test_terrain.py`). Offen: Leistung von 3D und Schattierung auf dem Telefon.

---

# Stand 0.11.6-dev (Engine 0.10.3-dev) · 29.12.2026

**Neu:** eigener Regler für das ruhende Wolkenbild, Nachtlicht für Wolken, Ortsnamen hinter Wolken, lesbare Gewässernamen. Erster Nutzer GewitterRadar 4.14.50 DEV. Status REVIEW. Ob „Automatisch“ auf dem Telefon jetzt scharf bleibt, kann nur Christian prüfen: Hier gibt es keine Grafikkarte.

---

# Stand 0.11.5-dev (Engine 0.10.2-dev) · 29.12.2026

**Neu: sechs Gewitterformen** (`form` je Wolkengebiet), erster Nutzer GewitterRadar 4.14.49 DEV. Status REVIEW, Geräteprüfung offen.

**Doppelter Stilwechsel, geklärt:** Die Anfrage nach einer Ringbeschriftung kommt vom Bildspeicher des bereits verworfenen Stils. Das Bild stimmt, es bleibt eine Meldung in der Konsole. Abfangen ginge nur über Interna von MapLibre; `celestial.py` lässt sie wie bei den Ortsschildern zu.

---

# Stand 0.11.4-dev (Engine 0.10.1-dev) · 28.12.2026

**Neu: Export2Git, Diagnosearchitektur, Gestenmessung.** Bericht: [docs/ABNAHME_0.11.md](docs/ABNAHME_0.11.md) · Realtest: [docs/ANLEITUNG_3-FINGER-JOE.md](docs/ANLEITUNG_3-FINGER-JOE.md) · Rückfall `frozen/v0.10.2-dev`, Commit `cf081cf`.

**3-Finger-Joe:** Ursache auf Christians Gerät gemessen, Behebung in 0.11.4-dev, auf dem Gerät bestätigt (28.12.2026, 18:40; keine formelle Abnahme). Erster echter Export am 28.12.2026, 17:11.

**Offener Befund der Engine 0.10.1:** Beim doppelten Stilwechsel in kurzer Folge fragt MapLibre mitunter die Beschriftung der Radiusringe des verworfenen Stils an und schreibt eine Warnung in die Konsole (CI, `celestial.py`, zu `23c9781`, nicht bei jedem Lauf). Für die Ortsschilder ist dasselbe seit 0.10.1 behoben. Behebung mit der nächsten Engine-Fassung.

---

# Stand 0.10.2-dev (Engine 0.10.1-dev) · 28.12.2026

**Neu: Laboratory mit A/B-Vergleich und erste echte Anwendung (PME-01).** Nachweis je Punkt: [docs/ABNAHME_PME-01.md](docs/ABNAHME_PME-01.md) · Sichtprüfung: [docs/ABNAHMEANLEITUNG_VM109.md](docs/ABNAHMEANLEITUNG_VM109.md) · Rückfallreferenz `frozen/v0.10.0-dev`, Commit `a34342e`.

0.10.0-dev ist seit 28.12.2026 auf VM109 installiert (Christians Meldung: 93/93 Prüfungen bestanden). 0.10.2-dev und Weather Station Premium 3.9.0 sind dort **noch nicht** geprüft. Der Befund „Ortsschild beim doppelten Stilwechsel“ ist im Code behoben: Die Ortsnamen werden vor dem Wechsel abgebaut.

---

# Stand 0.10.0-dev · 27.12.2026

**Neu: Plattform 0.10.** Nachweis je Punkt: [docs/ABNAHME_0.10.md](docs/ABNAHME_0.10.md). Rückfallreferenz: `frozen/v0.9.2-dev`, Commit `9495a7e52555e03c3ba0320382f72c1cc73d8c0e`; sie wurde nach Auftrag 0.10 gesichert und ist **keine Abnahme**.

| Prüfung 0.10 | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/platform/*.test.mjs` | Verträge gleich in Python und JavaScript, Client, Rückfallvorlage | 22/22 |
| `cd tests/ha && pytest` | Home-Assistant-Kern 2026.10.4: Einrichtung, Neuladen, Neustart, Entfernen, Pool, Abbruch, Reparatur, Profile, Rechte, Export | 44/44 |
| `tests/ha/live.py` | eigener Home-Assistant-Prozess mit Browser: Paket, Verwaltung, Testkarte, zwei nachgestellte Anwendungen, Neustart, Entfernen | 0 Fehler |
| `tests/browser/plattform.py` | Labor ohne Home Assistant: acht Störungen, Rückfall, Rückkehr, Vorschau | 0 Fehler |
| `tests/ha/dra.py` | Installation über das echte DRA V2 0.1.136, Vergleich aller Dateien, Neustart, Einrichtung | 0 Fehler |
| `hassfest` | amtliche Prüfung der Integrationsdateien | bestanden |
| alle bisherigen Prüfreihen | vollständige Regression der Engine, CI-Lauf 52180347046 | 0 Fehler |

**Offener Befund:** Beim doppelten Stilwechsel in kurzer Folge fragt MapLibre mitunter ein Ortsschild des verworfenen Stils an und schreibt eine Warnung in die Konsole. Das Bild danach stimmt. Behebung mit der nächsten Engine-Fassung.

**Nicht geprüft:** VM109, HACS, GewitterRadar und Weather Station im Betrieb, echte Geräte mit der Verwaltung.

Alles Weitere unten stammt aus 0.9.x und bleibt offen, solange nichts anderes dabeisteht.

---

# Stand 0.9.2-dev · 27.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md) · Nachweis je Punkt: [docs/ABNAHME_0.9.2.md](docs/ABNAHME_0.9.2.md), für 0.9.1 [docs/ABNAHME_0.9.1.md](docs/ABNAHME_0.9.1.md). Nichts ist ACCEPTED, auch 0.8 bis 0.9.1 nicht. Rückfallstand: 0.9.0-dev, Commit `aacf17887504b100752effc5fb3c9ac2d3db44df`.

## Durchgeführte Geräteprüfung
| Wer, wann | Stand | Gerät | Ergebnis | Nicht erfasst |
|---|---|---|---|---|
| Christian Köhler, 27.12.2026, Videoaufnahme gemeinsam mit ChatGPT ausgewertet | 0.9.0-dev | sein Android-Smartphone | vollständig flüssig, keine Einschränkung; positiv: Wolkenkörper, Kamera, Beleuchtung, Wolkenblitze, DGM200, Lichtstimmungen. **Befund:** Wolken bei Kamerabewegung teilweise krisselig | Modell, Browser, Qualitätsstufe, Bildrate, Wärme, Akku |
| Christian Köhler, 27.12.2026, 15:46 | 0.9.1-dev | sein Smartphone | Krisseln und Flimmern „fast verschwunden“, deutlich besser. Restliches Flimmern: Ursache gefunden, siehe D-46 | Messwerte, Szenario, Browser |
| Christian Köhler, 27.12.2026, 16:38 bis 18:37 | heutiges 0.9.2-dev, bis Commit `ef4887f` | sein Smartphone | „Läuft alles sehr gut“; Gesamtstand: „Sehr sehr gut, ich denke das können wir so lassen.“ Keine formelle Abnahme | Messwerte, Browserversion |

Das ist eine Sichtprüfung, keine Messung und keine Abnahme. Claude kennt das Video nicht, nur die Beschreibung im Auftrag. Auch die weiteren Rückmeldungen sind Eindrücke ohne Messwerte.

**Zweitbewertung durch ChatGPT, 27.12.2026:** Bericht, Abnahmematrix, ausgewählte Bilder und 13 grüne Prüfreihen angesehen; technisch und visuell positiv. Das ist keine Abnahme und keine Geräteprüfung.

## Geprüft (Cloud-Umgebung, Software-WebGL, Offline-Grundkarte, erfundene Wetterdaten)
| Prüfung | Umfang | Ergebnis |
|---|---|---|
| `node --test tests/unit/*.test.mjs` | Fachsperren, Cluster, Wolken, Licht, Synoptik, Zeit, Adapter gegen Antworten des WeatherRouter 1.0.7, Bildübernahme, Aktivität, Ereignisse, Schalter | 122/122 |
| `node tests/parity/run.mjs --ref …` | direkter Vergleich mit dem GewitterRadar-Original | 19 Fälle, 120 Schritte, 0 Abweichungen |
| `node --test tests/parity/golden.test.mjs` | aufgezeichnete Referenz, unverändert | 19/19 |
| `node tests/contract/ausschluss.mjs …` | DWD/OPERA-Vorrang gegen GewitterRadar | 1.572.864 Bildpunkte, 0 Abweichungen |
| `tests/browser/smoke.py` | 15 Fenstergrößen, 88 Szenarien, 10 Stile, Bedienung | 0 Fehler |
| `tests/browser/engine.py`, `nextgen.py`, `cinematic.py` | alle Prüfungen aus 0.6 bis 0.8 | 0 Fehler |
| `tests/browser/refine.py` | Wolkenruhe, atmosphärische Blitze in echter Zeit, Ereignisse genau einmal, Verankerung am Ort, Schalter, Kontextverlust, reduzierte Bewegung | 0 Fehler |
| `tests/browser/celestial.py` | Himmelsstand, Finsternis, Sterne, Sternschnuppen, Gefahrenlage, Schalter, Stilwechsel | 0 Fehler |
| `tests/browser/real.py` | Radar, Verlauf, Warnungen, Ganglinie, Datenqualität, Gerätediagnose | 0 Fehler |
| `tests/browser/embed.py` | Shadow DOM, strenge CSP, drei Karten, Umhängen, Abbau, ohne Worker, Handygröße | 0 Fehler |
| `tests/browser/images.py` | kein Symbol und keine Zahl ohne Bild nach Zoom-, Zeit- und Stilwechseln | 0 Fehler |
| `tests/browser/visual.py` | 35 Ansichten gegen die Bildreferenz von 0.8; nach dem Einbau des DGM200 nur die unteren zwei von 16 Bildreihen erneuert (dort stand der alte Quellenvermerk) | 0 Fehler |
| `scripts/dem-geotiff.py --pruefen` | Höhenumwandlung | größte Abweichung 0,23 m |
| CI | alles oben, dazu Firefox und WebKit unter Linux und OpenFreeMap mit Netz | siehe Actions |

**Einmalige Auffälligkeit:** In einem von mehreren Läufen von `smoke.py` brach Chromium wegen Speichermangels des Prüfrechners ab (8 GB, Software-Grafik). Die Wiederholung lief fehlerfrei, in der CI trat es nicht auf. Der Speicherverlauf über alle Szenarien gleicht 0.8 (Spitze 2,9 gegen 2,7 GB) und fällt danach wieder. Die Ursache ist nicht geklärt.

## Ungeprüft – bitte auf echten Geräten oder in einer Anwendung
1. **Keine echte Wettermessung war beteiligt.** Die Antwortformen stammen aus dem Quelltext des WeatherRouter 1.0.7, die Werte sind erfunden.
2. Das Update vom Nachmittag (D-45, D-46) auf Christians Smartphone: Flimmern bei stehender Karte noch einmal gezielt ansehen. Szenario Z11 mit stehender Karte, danach Z09.
3. Android mit Messwerten, iPhone, iPad, Companion-App: Bildrate, Wärme, Akku, gewählte Stufe. Dafür „Gerätediagnose“ im Labor öffnen, Messlauf starten, Bericht kopieren.
4. Safari auf iPhone, iPad, Mac sowie Edge.
5. Kontextverlust auf dem Handy (App lange im Hintergrund), Vollbild auf dem iPhone, Wischen über eine Karte in einer scrollenden Seite.
6. OpenFreeMap-Grundkarte ansehen, besonders den Wasserglanz.
7. Fachliche Sichtprüfung der Synoptik.
8. Atmosphärische Blitze mit einer Aktivitätsstufe aus einer echten Anwendung.
