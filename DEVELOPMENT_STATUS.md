# Entwicklungsstand · 0.2.0-dev · 24.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md). Nichts ist ACCEPTED.

## Geprüft (in der Cloud-Umgebung, Software-WebGL)
- `node --test tests/unit/*.test.mjs`: 21/21.
- `python3 tests/browser/smoke.py`: 8 Fenstergrößen, 10 Szenarien, 9 Stilwechsel, Antippen einer Warnfläche, Vergleich, Abbau – 0 Fehler. Nur Offline-Grundkarte.

## Ungeprüft
- OpenFreeMap-Grundkarte (Host in der Entwicklungsumgebung gesperrt): Stile, Straßen, Landkreise, Schriften.
- Echte Geräte (Android, iPad, Desktop-GPU), Touch, Speicherverbrauch, Bildrate.
- Öffentliches Labor (GitHub Pages) ist aktiv; die Sichtprüfung dort macht Christian (Host in der Entwicklungsumgebung gesperrt).
