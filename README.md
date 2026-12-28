# Premium Map Engine (PME)

**Originalentwicklung und ursprünglicher Urheber: Christian Köhler**

Gemeinsame Karten- und Wettervisualisierung für Weather Station Premium und GewitterRadar. Die Engine ist eine reine Frontend-Bibliothek auf MapLibre GL JS und läuft überall. Dazu kommt seit 0.10 eine Home-Assistant-Integration, die Versionen, Profile und Diagnose verwaltet. Stand: DEV, nicht für Produktivsysteme.

**In Home Assistant:** [Installation](docs/INSTALLATION.md) · **Ohne Installation ansehen:** [Kartenlabor](https://thedaimos.github.io/premium-map-engine-dev/lab/) · [Plattform-Prüfstand](https://thedaimos.github.io/premium-map-engine-dev/lab/plattform.html) · [Vorschau der Verwaltung](https://thedaimos.github.io/premium-map-engine-dev/lab/verwaltung.html)

```bash
python3 -m http.server 8080      # im Repository-Stamm
# Labor: http://localhost:8080/lab/ · Einbettungsprobe: /lab/einbettung.html
node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs
```

Mit Netzzugang im Labor „Grundkarte: OpenFreeMap“ wählen (Straßen, Landkreise).

**GitHub Pages:** Settings → Pages → Source „GitHub Actions“, dann unter Actions „Laboratory (GitHub Pages)“ starten.

Doku: [API](docs/API.md) · [Architektur](docs/ARCHITEKTUR.md) · [Plattform und Verträge](docs/PLATTFORM.md) · Konzepte: [GewitterRadar](docs/KONZEPT_GEWITTERRADAR.md), [Weather Station](docs/KONZEPT_WEATHERSTATION.md) · [Adapter](docs/ADAPTER.md) · [Integration](docs/INTEGRATION.md) · [Grafiken](docs/GRAFIKINVENTAR.md) · [Cluster-Parität](docs/CLUSTER_PARITAET.md) · [Leistung](docs/PERFORMANCE.md) · [Höhenquellen](docs/HOEHENQUELLEN.md) · [Bildgalerie](docs/bilder/0.9.0-dev/GALERIE.md)

**Aktuell (0.11, Export2Git, Diagnose, Gestenmessung):** [Bericht](docs/ABNAHME_0.11.md) · [3-Finger-Joe aufzeichnen](docs/ANLEITUNG_3-FINGER-JOE.md)

**Wartet auf Sichtprüfung (PME-01):** [Abnahmematrix](docs/ABNAHME_PME-01.md) · [Sichtprüfung auf VM109](docs/ABNAHMEANLEITUNG_VM109.md) · [Bilder](docs/bilder/0.10.2-dev/GALERIE.md)

Für die Zweitbewertung durch ChatGPT: [Bericht 0.10.0-dev mit Bildern](docs/BERICHT_CHATGPT.md) · [Abnahmematrix](docs/ABNAHME_0.10.md) · Vorgänger: [0.9.2](docs/BERICHT_0.9.2.md), [0.9.1](docs/BERICHT_0.9.1.md), [0.9.0](docs/BERICHT_0.9.md)

Einstieg: [AGENTS.md](AGENTS.md) · [HANDOVER.md](HANDOVER.md) · [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) · [docs/](docs/)
