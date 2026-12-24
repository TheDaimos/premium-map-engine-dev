# Entwicklungsstand · 0.5.0-dev · 24.12.2026

Status je Arbeitspaket: [ROADMAP.md](ROADMAP.md). Nichts ist ACCEPTED.

## Geprüft (in der Cloud-Umgebung, Software-WebGL)
- `node --test tests/unit/*.test.mjs`: 23/23.
- `python3 tests/browser/smoke.py`: 8 Fenstergrößen, 10 Szenarien, 9 Stilwechsel, Antippen einer Warnfläche, Vergleich, Abbau, dazu ein nachgestelltes Handy (393×740, DPR 3, Touch; Szenarien B, C, H, J) – 0 Fehler. Nur Offline-Grundkarte.

## Ungeprüft
- OpenFreeMap-Grundkarte: nur Mitternachtsblau von Christian auf Android angesehen (0.3.0-dev); Ebenenfolge in 0.4.0-dev nur per Test geprüft (Host in der Entwicklungsumgebung gesperrt).
- Christian hat 0.2.0-dev und 0.3.0-dev auf einem Android-Handy angesehen; 0.5.0-dev ist auf keinem echten Gerät geprüft.
- Echte Geräte (iPad, Desktop-GPU), Touch, Speicherverbrauch, Bildrate.
- Öffentliches Labor (GitHub Pages) ist aktiv; die Sichtprüfung dort macht Christian (Host in der Entwicklungsumgebung gesperrt).
