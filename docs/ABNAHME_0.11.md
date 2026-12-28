# Entwicklungsbericht 0.11.4-dev · Export2Git, Diagnosearchitektur, 3-Finger-Joe

Auftrag vom 28.12.2026, 12:26. Status **REVIEW**, nichts ist abgenommen. 0.11.0 bis 0.11.2 waren der Zwischenstand zum Messen. **0.11.4-dev behebt 3-Finger-Joe**, bestätigt von Christian auf seinem Gerät am 28.12.2026, 18:40: „Das hat funktioniert, keine Störungen!“ Eine formelle Abnahme ist das nicht.

| | |
|---|---|
| Ausgangsstand | 0.10.2-dev, Commit `cf081cf`, gesichert als `frozen/v0.10.2-dev` |
| Zielstand | Integration 0.11.4-dev, **Engine unverändert 0.10.1-dev**, Zweig `PME-0.11.xx` |
| Geänderte Repositories | `premium-map-engine-dev`, `Project-Log-And-Export` (Commit `22ef6d2`), `home-assistant-dev-toolkit` (Commit `99c6d9d`) |
| Nur gelesen | WeatherRouter, DRA V2, GewitterRadar |

A = automatisch, H = in echtem Home Assistant 2026.10.4 mit Browser, N = GitHub oder Finger **nachgestellt**, V = von Christian zu prüfen.

| Paket | Status | Umsetzung | Nachweis | Offen |
|---|---|---|---|---|
| EXP-01 Registrierung | REVIEW | Kennung `premium-map-engine`, Status vorbereitet | A | Status nach erstem echtem Export |
| EXP-02 Standard, Prüfer | REVIEW | Exportarten je Anwendung, strenge Prüfung für neue Anwendungen, Anwendungsfilter; der vorhandene Bestand ergibt dasselbe Ergebnis wie vorher | A, 6 Prüfungen | – |
| EXP-03 Export2Git | REVIEW | `export2git.py` | A, H, N, **echt** | erster echter Export am 28.12.2026, 17:11; vom Archivprüfer angenommen |
| EXP-04 Diagnosezentrale | REVIEW | Vertrag mit 10 Bereichen und 21 Anbietern | A, H | V |
| EXP-05 Einzel, Auswahl, gesamt | REVIEW | JSON, Text, Git | A, H | V |
| EXP-06 Anwendungen, Instanzen | REVIEW | je Fenster getrennt, letzter Stand nach dem Schließen | A, H | V |
| EXP-07 Gestendiagnose | REVIEW | `gestures.js`, `gesture-panel.js` | A, H, N | V |
| EXP-08 3-Finger-Joe | REVIEW | `touch-guard.js` | drei Messungen vom Gerät, H, N | ausdrückliche Abnahme |
| EXP-09 Datenschutz | REVIEW | Schranke vor dem Senden, feste Wortlisten | A, H, N | |
| EXP-10 Ressourcen | REVIEW | 25-mal gestartet und beendet: kein Horcher übrig | H | Speicher auf echten Geräten |
| EXP-11 Prüfungen | REVIEW | siehe unten | | |
| EXP-12 Android-Realabnahme | IN_PROGRESS | [Anleitung](ANLEITUNG_3-FINGER-JOE.md) | Verschieben, Zoomen, Drehen, Neigen nach zwei Screenshots | Doppeltipp, App-Wechsel, weitere Ansichten, iPad, Desktop |
| EXP-13 Dokumente | REVIEW | dieses Repository, Exportstandard, DEV-Toolkit | | Realgeräte-Ergebnisse folgen |

## 3-Finger-Joe
**Gemessen auf Christians Android-Gerät** (Home-Assistant-App, 28.12.2026, 17:11, 23 Sekunden im Fehlerzustand, keine verworfenen Ereignisse; Rohdaten nur im privaten Archiv):

| Befund | Beleg |
|---|---|
| Der Browser meldet Finger, die niemand auflegt: anfangs zwei, danach einen | 769 Ereignisse mit unbekannten Fingern |
| Neue Finger kommen vollständig an, mit Zeiger und richtigem `changedTouches`; nur `isPrimary` ist falsch | alle sechs Aufsetzer |
| Ein einzelner bewegter Finger dreht und zoomt | vier Berührungen: alle zoomten, zwei drehten auch, bis 53° |
| Verschieben kam kein einziges Mal zustande | 0 Verschiebungen |
| Ein Phantom verschwindet, sobald ein echter Finger seine Kennung übernimmt und abhebt | aus zwei wurde eins |

**Ursache:** MapLibre zählt `TouchEvent.touches`. Steht dort ein Phantom, wird aus einem Finger eine Zweifingergeste. Woher die Phantome im System kommen, ist nicht belegt.

**Zweite Messung** (0.11.3-dev, 17:57, 43 Sekunden, mit Normalzustand und Screenshot): 0.11.3 griff nicht ein. Beim Screenshot liegen drei Finger auf; ein `touchcancel` nennt nur einen davon. Für die beiden anderen kommt weder ein Ende noch `pointercancel`. Einer bleibt danach dauerhaft gemeldet. 0.11.3 hatte sich auf das Ende des Zeigers verlassen, das hier ausbleibt.

**Behebung** (`platform/client/touch-guard.js`): Der Client führt Buch, welcher Finger wirklich aufliegt, und nimmt Phantome aus der Liste, die MapLibre liest. Belege für ein Phantom: Beginn nie gesehen; Zeiger beendet oder neu vergeben; die Berührung wurde abgebrochen (gilt für alle Finger); ein neuer Finger meldet sich als erster; keine Regung, während andere zweimal aufsetzten und abhoben. Rührt sich ein ausgeschlossener Finger, zählt er sofort wieder. Alle Gesten bleiben die von MapLibre, auch das Drehen. Ohne Phantome ändert sich kein Ereignis. Keine Sperre, kein Zeitgeber, kein Neuaufbau; je Störung wird einmal die angefangene Geste beendet.

| Christians zweite Messung, auf einer Karte abgespielt (nur örtlich, Rohdaten nicht im Repository) | ohne Schutz | mit Schutz |
|---|---|---|
| 11 Berührungen mit einem Finger nach dem Screenshot | alle zoomen, 8 drehen, bis 262° | keine dreht, keine zoomt, alle verschieben |
| Berührungen mit zwei Fingern | verfälscht | zoomen und drehen |

**Dritte Messung, Nachher** (0.11.4-dev, 18:39, 43 Sekunden, zwei Screenshots, nichts verworfen):

| Nach dem Screenshot, auf dem Gerät | 0.11.3 (17:57) | 0.11.4 (18:39) |
|---|---|---|
| Berührungen mit einem Finger | 11 | 10 |
| davon ungewollt gezoomt | 11 | 0 |
| davon ungewollt gedreht | 8 | 0 |
| davon verschoben | keine sauber | alle 10 |
| Berührungen mit zwei Fingern | verfälscht | 8, Zoomen, Drehen und Neigen kamen zustande |

Der Browser meldet die Phantome weiterhin (bis zu drei Finger, wo einer aufliegt); die Karte zählt sie nicht mehr. **Auf dem Gerät noch nicht gemessen:** Doppeltipp, Wechsel in eine andere App, andere Karten als das Laboratory, iPad, Desktop.

Im Testsystem mit demselben Muster geprüft: Verschieben, Zoomen, Drehen, Neigen, Doppeltipp; dazu eine zweite Art der Störung und echte Browser-Ereignisse.

Eine Anwendung kann den Schutz mit `mount(target, { touchGuard: false })` abschalten. Die interne Karte der Wetterstation und GewitterRadar benutzen ihn nicht.

## Prüfungen
| Prüfung | Ergebnis |
|---|---|
| `tests/platform`, `tests/unit`, `tests/parity` | 176/176 |
| `tests/ha` (pytest, darin Diagnose, Messung, Export2Git) | 75/75 |
| `tests/ha/gesten.py`: Einrichten, Messen, Phantomkontakte, Übertragen, Ausfall, Handy, iPad, Desktop | 0 Fehler |
| `tests/ha/live.py`: Installation bis Entfernen | 0 Fehler |
| `Project-Log-And-Export`: Prüfer mit künstlichen Daten | 6/6 |
| `tests/ha/dra.py`: Installation über das echte DRA V2 0.1.136 vom Zweig `PME-0.11.xx` | 41 Dateien identisch, 0 Fehler |
| `tests/ha/wsp.py` in der CI: zusammen mit Weather Station Premium 3.9.0 und echter Grundkarte, auch Aktualisierung von 0.10.0 | 0 Fehler |
| Bildprüfungen der unveränderten Engine | CI-Lauf 52312630509 (`7829851`): alle Prüfreihen bestanden. In früheren Läufen scheiterten einzelne Punkte an zu kurzen Wartefristen auf langsamen Rechnern (SKY9-04, CEL-09); die Fristen sind verlängert |
| künstliche Exporte der PME gegen den Prüfer des Archivs | angenommen |

**Nicht geprüft:** Safari, VM109, Verhalten auf schwachen Geräten.

## Sicherheit
- Der Schlüssel liegt im Konfigurationseintrag von Home Assistant, wie bei anderen Integrationen unverschlüsselt in `.storage` und damit auch im Backup. Er steht in keiner Antwort an den Browser, in keinem Export und nicht im Protokoll (geprüft).
- Das Ziel steht fest im Code. Vor jeder Übertragung: richtiger Name, privat, beschreibbar. Sonst wird nichts gesendet.
- Findet die letzte Schranke Schlüssel, Anmeldedaten, Adressen, private IP-Adressen oder Koordinatenfelder, bricht sie ab, statt zu schwärzen.
- Messungen lehnt der Server ab, sobald sie etwas anderes enthalten als Zahlen, Schalter und feste Wörter.

## Ressourcen
Ohne Messung kommt kein Horcher und kein Zeitgeber dazu; die Diagnoseanbieter werden gelesen, wenn der Client ohnehin meldet (alle 30 s bei sichtbarem Fenster). Während einer Messung: passive Horcher am Kartenfeld, höchstens 20 Bewegungen je Sekunde und Finger, 1500 Bewegungen und 2500 andere Ereignisse, nach 20 Minuten Schluss. Verworfenes und Lücken stehen im Bericht. Der Server hält höchstens vier Messungen für zwei Stunden im Arbeitsspeicher.

## Grenzen
- Die Bereiche zeigen die zuletzt geöffnete Karte eines Fensters; mehrere Karten in einem Fenster zählt „Karten“.
- Eingaben auf der internen Karte der Wetterstation misst die PME nicht.
- `source.commit` bleibt leer: Eine Installation kann ihren Commit nicht belegen. Prüfsummen von Bündel, Client und Modulen stehen im Export.

## Bilder
Alle aus dem Testsystem, mit erfundenem Wetter und nachgestelltem GitHub: [`bilder/0.11.0-dev/`](bilder/0.11.0-dev/).
