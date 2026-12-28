# Entwicklungsbericht 0.11.0-dev · Export2Git, Diagnosearchitektur, 3-Finger-Joe

Auftrag vom 28.12.2026, 12:26. Status **REVIEW**, nichts ist abgenommen. **3-Finger-Joe ist nicht behoben:** Der Auftrag verlangt erst Messdaten vom betroffenen Gerät. 0.11.0-dev ist der dafür vorgesehene Zwischenstand.

| | |
|---|---|
| Ausgangsstand | 0.10.2-dev, Commit `cf081cf`, gesichert als `frozen/v0.10.2-dev` |
| Zielstand | Integration 0.11.0-dev, **Engine unverändert 0.10.1-dev**, Zweig `PME-0.11.xx` |
| Geänderte Repositories | `premium-map-engine-dev`, `Project-Log-And-Export` (Commit `22ef6d2`), `home-assistant-dev-toolkit` (Commit `99c6d9d`) |
| Nur gelesen | WeatherRouter, DRA V2, GewitterRadar |

A = automatisch, H = in echtem Home Assistant 2026.10.4 mit Browser, N = GitHub oder Finger **nachgestellt**, V = von Christian zu prüfen.

| Paket | Status | Umsetzung | Nachweis | Offen |
|---|---|---|---|---|
| EXP-01 Registrierung | REVIEW | Kennung `premium-map-engine`, Status vorbereitet | A | Status nach erstem echtem Export |
| EXP-02 Standard, Prüfer | REVIEW | Exportarten je Anwendung, strenge Prüfung für neue Anwendungen, Anwendungsfilter; der vorhandene Bestand ergibt dasselbe Ergebnis wie vorher | A, 6 Prüfungen | – |
| EXP-03 Export2Git | REVIEW | `export2git.py` | A, H, N | **V: echte Übertragung** |
| EXP-04 Diagnosezentrale | REVIEW | Vertrag mit 10 Bereichen und 20 Anbietern | A, H | V |
| EXP-05 Einzel, Auswahl, gesamt | REVIEW | JSON, Text, Git | A, H | V |
| EXP-06 Anwendungen, Instanzen | REVIEW | je Fenster getrennt, letzter Stand nach dem Schließen | A, H | V |
| EXP-07 Gestendiagnose | REVIEW | `gestures.js`, `gesture-panel.js` | A, H, N | V |
| EXP-08 3-Finger-Joe | **BLOCKED** | Messung bereit, Fehlerbild künstlich nachgestellt | N | **Messung auf dem Android-Gerät** |
| EXP-09 Datenschutz | REVIEW | Schranke vor dem Senden, feste Wortlisten | A, H, N | |
| EXP-10 Ressourcen | REVIEW | 25-mal gestartet und beendet: kein Horcher übrig | H | Speicher auf echten Geräten |
| EXP-11 Prüfungen | REVIEW | siehe unten | | |
| EXP-12 Android-Realabnahme | **OPEN** | [Anleitung](ANLEITUNG_3-FINGER-JOE.md) | – | V |
| EXP-13 Dokumente | REVIEW | dieses Repository, Exportstandard, DEV-Toolkit | | Realgeräte-Ergebnisse folgen |

## 3-Finger-Joe: was belegt ist und was nicht
| Aussage | Stand |
|---|---|
| Christian sieht im Labor: nach dem Drei-Finger-Screenshot dreht ein einzelner Finger die Karte, statt sie zu verschieben | beobachtet |
| MapLibre zählt Finger über `TouchEvent.touches`; Zeigerereignisse benutzt es für Finger nicht | im Quellcode von 6.6.0 gelesen |
| Meldet der Browser **genau einen** Finger zu viel, dreht ein einzelner Finger die Karte | künstlich nachgestellt, 12,9° |
| Bei **zwei** gemeldeten Fingern zu viel dreht sie nicht, sie verschiebt nur gebremst | künstlich nachgestellt, 0,0° |
| Auf Christians Gerät bleibt nach dem Screenshot ein Finger gemeldet | **Vermutung, nicht gemessen** |

Das Fehlerbild passt also zu einem einzelnen Phantomkontakt. Mehr sagt der Versuch nicht: Er zeigt, was MapLibre dann tut, nicht was Android liefert.

## Prüfungen
| Prüfung | Ergebnis |
|---|---|
| `tests/platform`, `tests/unit`, `tests/parity` | 171/171 |
| `tests/ha` (pytest, darin Diagnose, Messung, Export2Git) | 73/73 |
| `tests/ha/gesten.py`: Einrichten, Messen, Phantomkontakte, Übertragen, Ausfall, Handy, iPad, Desktop | 0 Fehler |
| `tests/ha/live.py`: Installation bis Entfernen | 0 Fehler |
| `Project-Log-And-Export`: Prüfer mit künstlichen Daten | 6/6 |
| `tests/ha/dra.py`: Installation über das echte DRA V2 0.1.136 vom Zweig `PME-0.11.xx` | 41 Dateien identisch, 0 Fehler |
| `tests/ha/wsp.py` in der CI: zusammen mit Weather Station Premium 3.9.0 und echter Grundkarte, auch Aktualisierung von 0.10.0 | 0 Fehler |
| Bildprüfungen der unveränderten Engine | CI-Lauf 52312630509 (`7829851`): alle Prüfreihen bestanden. In früheren Läufen scheiterten einzelne Punkte an zu kurzen Wartefristen auf langsamen Rechnern (SKY9-04, CEL-09); die Fristen sind verlängert |
| künstliche Exporte der PME gegen den Prüfer des Archivs | angenommen |

**Nicht geprüft:** echtes GitHub, echtes Android, Drei-Finger-Geste, Safari, VM109, Verhalten auf schwachen Geräten.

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
