# Entwicklungsstand · 0.1.0-dev · 24.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md). Nichts ist ACCEPTED.

## Geprüft (in der Cloud-Umgebung, Software-WebGL)
- `node --test tests/unit/*.test.mjs`: 17/17.
- GitHub Actions „CI“ auf `9c92641`: erfolgreich (Unit, Browser, Paket).
- `python3 tests/browser/smoke.py`: 8 Fenstergrößen, 10 Szenarien, 9 Stilwechsel, Vergleich, Abbau – 0 Fehler. Nur Offline-Grundkarte.

## Ungeprüft
- OpenFreeMap-Grundkarte (Host in der Entwicklungsumgebung gesperrt): Stile, Straßen, Landkreise, Schriften.
- Echte Geräte (Android, iPad, Desktop-GPU), Touch, Speicherverbrauch, Bildrate.
- GitHub Pages: noch nicht aktiviert, Auslieferung wird deshalb übersprungen.
