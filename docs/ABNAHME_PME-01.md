# Abnahmematrix · PME-01 (28.12.2026)

PME **0.10.2-dev** (Engine 0.10.1-dev) und Weather Station Premium **3.9.0 DEV**. **ACCEPTED vergibt nur Christian.**

**Art der Prüfung**
- **A** automatisch ohne Browser (`node --test`, `pytest`)
- **H** echtes Home Assistant 2026.10.4 als eigener Prozess mit Chromium, beide Integrationen aus ihren Paketen: `tests/ha/wsp.py`. Der WeatherRouter war **nachgestellt**, seine Werte erfunden. Grundkarte in der Entwicklungsumgebung: Ersatzkacheln aus Natural Earth; in der CI das echte OpenFreeMap
- **V** VM109 und echte Geräte: **noch nicht geprüft**, [Anleitung](ABNAHMEANLEITUNG_VM109.md)

## Die 13 Fälle aus Abschnitt 9
| Nr. | Fall | Art | Ergebnis |
|---|---|---|---|
| 1 | Wetterstation ohne PME | A, H | interne Karte, Zustand „Nicht installiert“, auch bei eingeschaltetem Wunsch keine Störung |
| 2 | PME installiert, ausgeschaltet | A, H | interne Karte, keine Anmeldung bei der PME |
| 3 | Einschalten über das Menü | H | wirkt sofort, Zustand „Verfügbar und betriebsbereit“ |
| 4 | Karte wirklich über die PME | H | Fachkarte und Wetter-Meldungen; Radar, Warnflächen, Messstellen, Zugrichtung; 0 Kartenfehler |
| 5 | Ausschalten und zurück | H | auch bei offener Karte, ohne Neustart |
| 6 | Ausfall bei laufender Karte | H | Grafikverlust und abgeschaltete Integration: interne Karte übernimmt, Grund sichtbar, Wunsch bleibt |
| 7 | Wiederherstellung | H | „Erneut verbinden“ und ein selbsttätiger Versuch |
| 8 | Neustart von Home Assistant | H | Bild bleibt während des Neustarts stehen; danach baut Home Assistant das Dashboard neu auf, die nächste Karte zeichnet wieder die PME, keine verwaiste Anmeldung |
| 9 | Neuladen des Browsers | H | Wahl bleibt |
| 10 | Mehrere Fenster und Ansichten | H | eigene Wahl je Fenster, beide in der Diagnose, Schließen meldet ab |
| 11 | Desktop, iPad, Android | H, nur Fenstergrößen und Touch | zeichnet, kein seitliches Verschieben. **Echte Geräte: V** |
| 12 | Aufräumen | H | sechsmal geöffnet und geschlossen: eine Karte offen, danach keine, keine Anmeldung übrig. Arbeitsspeicher des Browsers nicht gemessen |
| 13 | WeatherRouter unverändert | A, H | gleiche Anfragearten, nicht mehr Mosaikanfragen als intern. **Echter WeatherRouter: V** |

## Abnahmekriterien aus Abschnitt 12
| Kriterium | Ergebnis | Offen |
|---|---|---|
| Labor zeigt eine echte, bedienbare PME-Karte | belegt (H) | Sichtprüfung |
| Wetterstation kann wahlweise die lokale PME benutzen | belegt (H) | VM109 |
| mindestens eine echte Kartenansicht über die PME | belegt (H): DWD-Karte | VM109, echte Daten |
| Instanz erscheint in der Diagnose | belegt (H): Anwendung, Version, Instanz, Profil, Engine, Funktionen, Zustand, Startzeit, Fehler, letzte Meldung, Ebenen | |
| interne Engine vollständig | belegt: `dwd-map.js` unverändert, Prüfungen wie 3.8.65 | |
| Ausfall der PME beherrscht | belegt (H) | |
| bestehende Anwendungen und Referenzstände unberührt | belegt: GewitterRadar, WeatherRouter, DRA, 3.8 und FINAL nicht verändert | |

## Aktualisierung von 0.10.0
Geprüft (H): Nichts schaltet von selbst um. Die Wetterstation zeichnet mit Engine 0.10.0 und nach dem Aktivieren von Revision 2 mit 0.10.1.

## Auslieferung
Geprüft mit dem echten DRA V2 0.1.136 in einem Testsystem (`tests/ha/dra.py`): Weather Station Premium vom Zweig `WSP-3.9.xx`, 390 Dateien, alle identisch mit dem Commit, danach eingerichtet. DRA empfiehlt für dieses Repository von sich aus `main`, einen älteren Stand: Der Zweig muss von Hand gewählt werden.

## Befund aus der Prüfung mit echter Grundkarte
Mit der echten OpenFreeMap-Karte kam nach einem Grafikausfall die PME schon zurück, bevor die interne Karte fertig aufgebaut war; auf einem langsamen Rechner sah man dadurch keinen stabilen Rückfall. Behoben in der Wetterstation (`c5c5767`): Der selbsttätige Versuch wartet, bis die interne Karte steht, nach einem Grafikausfall mindestens eine Minute. Danach liefen alle Prüfpunkte mit der echten Grundkarte fehlerfrei durch.

## Grenzen
- Kein Nachweis mit echten Wetterdaten, echtem WeatherRouter, echten Geräten, Safari.
- Bildrate und Startzeit stammen aus Software-Grafik und sagen nichts über echte Geräte.
- Grafikspeicher, GPU-Last, Temperatur und Akku bleiben „nicht verfügbar“.
