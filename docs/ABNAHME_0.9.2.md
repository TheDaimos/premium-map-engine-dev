# Abnahmematrix · 0.9.2-dev

Grundlage: Christians Wünsche vom 27.12.2026 und die Punkte der Zweitbewertung. **ACCEPTED vergibt nur Christian.** „Belegt“ heißt: automatisch oder per Bild geprüft, mit erfundenem Wetter und Software-Grafik. Für Wolken und Blitze gilt weiter die [Matrix 0.9.1](ABNAHME_0.9.1.md).

Prüfungen: K `tests/browser/celestial.py`, U `tests/unit/celestial.test.mjs`. Bilder in [bilder/0.9.2-dev](bilder/0.9.2-dev/GALERIE.md).

| Nr. | Wunsch | Ergebnis | Beleg | Offen |
|---|---|---|---|---|
| 1 | Sonne bei Tag, Mond am Abend und nachts | belegt | K „SKY9-03“ bis „-07“, U „SKY9-01“, „-02“; `himmel/01–03` | |
| 2 | Sterne und Sternbilder, mal heller, mal dunkler | belegt | U „SKY9-09“, „-10“, K „SKY9-08“; `himmel/04`, Film 02 | |
| 3 | Sternschnuppen, langer Schweif, verschiedene Stärken | belegt | U „SKY9-12“, K „SKY9-13“ bis „-15“; `himmel/08`, Film 02 | |
| 4 | Christians Silbermond und Blutmond | belegt | K „SKY9-17“ bis „-19“, U „SKY9-16“; `himmel/07`, Film 01 | |
| 5 | Planeten, Milchstraße | belegt | U „SKY9-11“; `himmel/05`, `06` | |
| 6 | Dämmerung ohne Lichtsprung | belegt | U „SKY9-20“; Film 01 | |
| 7 | Gefahrenlage standardmäßig ohne Himmel, nichts entfernt | belegt | U „CEL-01“, K „CEL-04“ bis „-07“; `vergleich/01` | Christians Sichtprüfung |
| 8 | Eigenständige Celestial Engine | belegt | `src/celestial/`, [Architektur](ARCHITEKTUR.md); Umbau ohne Bildänderung (höchstens 3 von 255) | |
| 9 | Messung, Berechnung, Illustration getrennt | belegt | U „CEL-03“, `getSky().basis`, `AGENTS.md` | Anwendungen müssen es übernehmen |
| 10 | Ganz oder teilweise abschaltbar, übersteht Stilwechsel | belegt | U „CEL-02“, K „CEL-08“, „CEL-09“ | |
| 11 | Flüssig auf dem Smartphone | teilweise | Christians Eindruck: „Läuft alles sehr gut“ | **Bildrate, Akku, Wärme messen** |
| 12 | Safari, iPhone, iPad, Edge | offen | nur WebKit unter Linux | echte Geräte |
| 13 | Echte Wetterdaten | offen | | laufende Anwendung |
| 14 | Geschützte Rückfallreferenz | offen | Vorgehen in [HANDOVER](../HANDOVER.md) | **Christians Abnahme** |
