# Premium Map Engine (PME)

**Originalentwicklung und ursprünglicher Urheber: Christian Köhler**

Gemeinsame Karten- und Wettervisualisierung für Weather Station Premium und GewitterRadar. Reine Frontend-Bibliothek auf MapLibre GL JS, keine Home-Assistant-Integration, kein Hintergrunddienst. Stand: DEV.

```bash
python3 -m http.server 8080      # im Repository-Stamm
# Labor: http://localhost:8080/lab/ · Einbettungsprobe: /lab/einbettung.html
node --test tests/unit/*.test.mjs tests/parity/golden.test.mjs
```

Mit Netzzugang im Labor „Grundkarte: OpenFreeMap“ wählen (Straßen, Landkreise).

**GitHub Pages:** Settings → Pages → Source „GitHub Actions“, dann unter Actions „Laboratory (GitHub Pages)“ starten.

Doku: [API](docs/API.md) · [Architektur](docs/ARCHITEKTUR.md) · [Adapter](docs/ADAPTER.md) · [Integration](docs/INTEGRATION.md) · [Grafiken](docs/GRAFIKINVENTAR.md) · [Cluster-Parität](docs/CLUSTER_PARITAET.md) · [Leistung](docs/PERFORMANCE.md) · [Höhenquellen](docs/HOEHENQUELLEN.md) · [Bildgalerie](docs/bilder/0.9.0-dev/GALERIE.md)

Für die Zweitbewertung durch ChatGPT: [Bericht 0.9.2-dev mit Bildern](docs/BERICHT_CHATGPT.md) · [Abnahmematrix](docs/ABNAHME_0.9.2.md) · Vorgänger: [0.9.1](docs/BERICHT_0.9.1.md), [0.9.0](docs/BERICHT_0.9.md)

Einstieg: [AGENTS.md](AGENTS.md) · [HANDOVER.md](HANDOVER.md) · [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md) · [docs/](docs/)
