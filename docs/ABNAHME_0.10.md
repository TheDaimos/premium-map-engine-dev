# Abnahmematrix · 0.10.0-dev

**ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch geprüft, mit erfundenen Daten. Prüfungen: H `tests/ha` (Home-Assistant-Kern), L `tests/ha/live.py` (echter Prozess mit Browser), P `tests/platform` (Verträge, Client), B `tests/browser/plattform.py` (Labor).

| Nr. | Forderung (Abschnitt im Auftrag) | Ergebnis | Beleg | Offen |
|---|---|---|---|---|
| 1 | Ausgangsstand als geschützte Rückfallreferenz (2) | teilweise | Zweig `frozen/v0.9.2-dev` | Schreibschutz in GitHub |
| 2 | Engine läuft ohne Home Assistant (1, 17) | belegt | alle bisherigen Prüfreihen, B | |
| 3 | Einrichtung, Optionen, Neuladen, Entladen, Entfernen (4) | belegt | H `test_setup`, L | VM109 |
| 4 | Neustart erhält Zustand, nicht Sitzungen (4, 10) | belegt | H, L | |
| 5 | Ohne WeatherRouter, GewitterRadar, Weather Station lauffähig (4) | belegt | H `test_works_alone` | |
| 6 | Mehrere Engine-Fassungen gleichzeitig, keine Konflikte (5) | belegt | B, L: 0.9.2 und 0.10 auf einer Seite | Safari |
| 7 | Prüfsummen, unveränderliche Versionen, Mehrfachnutzung (5, 6) | belegt | H `test_pool`, Paketbau | |
| 8 | Fehlende und beschädigte Dateien erkannt, nie ausgeliefert, reparierbar (5, 6) | belegt | H | |
| 9 | Abgebrochenes Update lässt alten Stand laufen (6, 9) | belegt | H: Abbruch an fünf Stellen, kaputtes Paket | Stromausfall am Gerät |
| 10 | Keine Löschung bei Referenz, Speicheranzeige (6) | belegt | H, L | |
| 11 | Unveränderliche Profilrevisionen, Vergleich, Rückfall, Sicherung (7, 9) | belegt | H `test_profiles`, L | |
| 12 | Neues DEV-Modul nie automatisch in STABLE (8) | belegt | H `test_update_offers_but_does_not_switch` | |
| 13 | Registry, Lebenszeichen, Zeitgrenze (10) | belegt | H `test_consumers` | |
| 14 | Handshake mit Gründen, kein Ausfall der Anwendung (11, 16) | belegt | P 14 Fälle, B acht Störungen | echte Anwendung |
| 15 | GewitterRadar 4.14.46 DEV wird angenommen | belegt | P, L (nachgestellt) | echte Anwendung |
| 16 | Diagnose A bis E, feste Codes (12, 13) | belegt | H, L | |
| 17 | Wetterdatenfehler ist kein Engine-Fehler; Fehler bleiben beim Verursacher (13) | belegt | H, L | |
| 18 | Nicht Messbares als „nicht verfügbar“ (12) | belegt | H | Temperatur, Akku, Auslastung bleiben unmessbar |
| 19 | Export ohne private Angaben (14) | belegt | H `test_export_is_clean` | |
| 20 | Export2Git und DEV Tools (14) | vorbereitet | Umschlag im Export | Anbindung nicht gebaut |
| 21 | Verwaltung, zehn Bereiche, Handy, iPad, Desktop (15) | belegt | L, [Bilder](bilder/0.10.0-dev/GALERIE.md) | **Christians Sichtprüfung** |
| 22 | Keine dauerhaft laufende Karte in der Verwaltung (15) | belegt | L | |
| 23 | Labor als Testclient (17) | belegt | B | |
| 24 | Konzepte aus echtem Code (18) | erstellt | [GR](KONZEPT_GEWITTERRADAR.md), [WSP](KONZEPT_WEATHERSTATION.md) | Christians Entscheidung |
| 25 | Rechte: Verwaltung nur für Administratoren (4, 19) | belegt | H `test_permissions`, alle Befehle | |
| 26 | Vollständige Regression der Darstellung (19) | belegt | CI-Lauf 52180347046, [Bericht](BERICHT_CHATGPT.md) | echte Geräte |
| 27 | Installationspaket (20) | belegt | L installiert daraus; `tests/ha/dra.py` installiert über das echte DRA V2 0.1.136 | HACS, VM109 |

Offene Punkte aus 0.9.x stehen unverändert in [ABNAHME_0.9.2.md](ABNAHME_0.9.2.md) und [ABNAHME_0.9.1.md](ABNAHME_0.9.1.md).
