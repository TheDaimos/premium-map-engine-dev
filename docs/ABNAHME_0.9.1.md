# Abnahmematrix · 0.9.1-dev

Vorgabe: Auftrag „Atmospheric & Lightning Refinement“ vom 27.12.2026. **ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch oder per Bild geprüft, mit **erfundenen Werten** und **Software-WebGL ohne Grafikkarte**. „Offen“ heißt: hier nicht prüfbar.

Prüfungen: F `tests/browser/refine.py`, U `tests/unit/refine.test.mjs`, P `tests/parity/`, V `visual.py`, C `cinematic.py`, N `nextgen.py`, E `engine.py`, S `smoke.py`, B `tests/bench/bewegt.py`. Bilder: `docs/bilder/0.9.1-dev/`.

| Nr. | Punkt des Auftrags | Ergebnis | Beleg | Offen |
|---|---|---|---|---|
| 1 | Christians Geräteprüfung festgehalten | belegt | [Status](../DEVELOPMENT_STATUS.md) | Gerät, Browser, Messwerte |
| 2.1 | Rückfallstand gesichert | belegt | `aacf17887504b100752effc5fb3c9ac2d3db44df` auf `main` | Versions-Tag: Zugang lässt keine Tags zu |
| 2.2 | Bisherige Funktionen erhalten | belegt | V 35 Ansichten gegen die Referenz, C, N, E, S und alle übrigen Reihen | |
| 2.3 | Bisherige Wolkenblitze nicht schlechter | belegt | fünf Aufnahmen gegen 0.9.0: mittlere Abweichung höchstens 0,5 von 255, nie dunkler; `blitze/01–03` | Christians Urteil |
| 3.1 | Ursache der krisseligen Wolken | belegt | D-41: Neubeginn der Verfeinerung je Kameraschritt bei verringerter Auflösung; Bild `vergleich/02-bewegung-regenzelle` | |
| 3.2 | Ruhig beim Drehen, Schieben, Zoomen, Neigen | belegt | F „CLD9-02“; Abweichung 3,4 → 2,2 (Mittel), 5,4 → 2,2 (Hoch); Film 01 | **Smartphone** |
| 3.3 | Keine Geisterbilder, keine harten Wechsel | belegt | F „CLD9-03“: nach dem Anhalten exakt das ruhende Bild; U „CLD9-01“ | |
| 3.4 | Automatische Qualität bleibt, volle Stufe bei Reserve | belegt | U Regler; [Leistung](PERFORMANCE.md) | volle Stufe in Bewegung auf echter Grafikkarte nicht erprobt |
| 4 | Zwei unabhängige, kombinierbare Mechanismen | belegt | U „ATM9-05“, F; `blitze/10` | |
| 5.1 | In der Wolke, zwischen Wolken, diffus, begrenzt, Nachbarn beleuchtet | belegt | U „ATM9-03“; `blitze/04–06` | |
| 5.2 | Als Illustration gekennzeichnet | belegt | F „ATM9-06“, Hinweis im Bild, Schaltertext | Anwendungen müssen den Hinweis übernehmen |
| 5.3 | Keine Wirkung auf Statistik, Cluster, Gefahr, Warnung, Historie, Orte | belegt | U „EVT9-01“, F „ATM9-06“ | |
| 5.4 | Ohne Aktivität keine Animation | belegt | U „ATM9-01“, „ATM9-02“, F „ATM9-08“, B 0 Bilder | |
| 6 | Fünf Stufen, organisch, weich, begrenzt, kein Stroboskop | belegt | U „ATM9-03“, „ATM9-04“, „ATM9-05“; Film 03 | echte Aktivitätswerte |
| 7.1 | Quellen Blitzortung, WeatherRouter, GewitterRadar, Home Assistant | belegt | U „ADP9-01“, [Adapter](ADAPTER.md#ereignisse-aus-home-assistant) | laufende Installation |
| 7.2 | Kanal aus der Wolke bis zum gelieferten Ort | belegt | U „EVT9-03“, „EVT9-10“ (auch am Wolkenrand), F „EVT9-08“ bei zwei Kameras; `blitze/08` | |
| 7.3 | Ohne Ort kein Einschlag | belegt | U „EVT9-02“, F „EVT9-09“ | |
| 7.4 | Gelieferter Typ gilt; unbekannt nur als Illustration | belegt | U „EVT9-03“, F „EVT9-06“; `blitze/09` | |
| 7.5 | Keine doppelten Effekte | belegt | U „EVT9-04“, F „EVT9-07“ | |
| 7.6 | Historie nur in der Wiedergabe | belegt | U „EVT9-05“ | |
| 8 | Gemeinsames Licht: Wolke, Unterseite, Nachbarn, Verdeckung, Tageszeit, Gelände, Wasser, Regen | belegt | `blitze/03`, `08`, `11`, `vergleich/01` | Christians Urteil |
| 9.1 | Sieben Einstellungen | belegt | sechs neue Schalter, automatische Qualität bestand; `geraete/02` | |
| 9.2 | Bleiben bei Ansicht, Stil, neuen Daten | belegt | U „SET9-01“, F „SET9-02“ | |
| 10.1 | Bedienung bleibt flüssig | teilweise | B: Eco bis Mittel 0 bis 4 % mehr je Bild, Hoch rund 10 % | **Smartphone** |
| 10.2 | Verborgene Karte, Kontextverlust, mehrere Karten | belegt | C, N, F „ATM9-09“ | |
| 10.3 | Reduzierte Bewegung | belegt | F „A11Y9-01“: keine Impulse, alle Blitze sichtbar | |
| 10.4 | Ressourcen bei ausgeschalteten Effekten | belegt | F „ATM9-07“ | |
| 11 | Zehn Szenarien, Vergleichsbilder, Filme | belegt | Labor `z01`–`z10`, [Galerie](bilder/0.9.1-dev/GALERIE.md) | |
| 12 | Regressionstests, Cluster-Parität | belegt | U 14 neue Prüfungen, F 23 Prüfungen, P unverändert 19/19 | |
| 13 | Dokumentation und Bericht | belegt | [Bericht](BERICHT_CHATGPT.md) | |
| 14 | Arbeitsgrenzen | belegt | geschrieben nur in dieses Repository; WeatherRouter und GewitterRadar nur gelesen | |

**Bewusst geänderte Regel:** „Kein Lichteffekt ohne geliefertes Ereignis“ heißt jetzt „kein Lichteffekt ohne Lieferung“ (Ereignis oder gültige Gewitteraktivität), wie im Auftrag verlangt (D-42).

**Weiter offen aus früheren Ständen:** echte Wetterdaten in einer laufenden Anwendung, Messwerte echter Geräte, Safari und iPhone, Synoptik fachlich, amtliche Uferabschnitte, einmaliger Speicherabbruch des Prüfrechners. Siehe [Matrix 0.9.0](ABNAHME_0.9.md).
