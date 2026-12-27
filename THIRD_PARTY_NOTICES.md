# Rechte Dritter

Die Gemeinschaftslizenz in `LICENSE` gilt nur für die eigenen Bestandteile. Folgendes bleibt unter eigenen Bedingungen:

| Bestandteil | Herkunft | Lizenz |
|---|---|---|
| MapLibre GL JS 6.6.0 (`vendor/maplibre/`, unverändert) | npm `maplibre-gl@6.6.0` | BSD-3-Clause, siehe `vendor/maplibre/LICENSE.txt` |
| Offline-Geografie (`fixtures/geo/`, zugeschnitten und gerundet) | [Natural Earth](https://github.com/nvkelso/natural-earth-vector) | gemeinfrei |
| Geländeschummerung (`fixtures/geo/relief-europe.webp`, umgerechnet mit `scripts/relief.py`) | [Natural Earth](https://github.com/nvkelso/natural-earth-raster), `SR_HR` | gemeinfrei |
| Höhen für das Labor, Deutschland (`fixtures/dem/`; umprojiziert, zusammengefasst und auf 0,25 m gerundet mit `scripts/dem-geotiff.py`) | DGM200, © GeoBasis-DE / [BKG](https://www.bkg.bund.de) (2026) [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0) (Daten verändert) | Datenlizenz Deutschland – Namensnennung – 2.0; Quellen- und Veränderungsvermerk sichtbar in der Karte |
| Höhen für das Labor, außerhalb Deutschlands (`fixtures/dem/`, umprojiziert) | NASA/NGA SRTM30, 30 Bogensekunden; bezogen über [K-Francis-H/srtm30](https://github.com/K-Francis-H/srtm30) | von NASA ohne Einschränkung weitergegeben; Quellenangabe „NASA SRTM30“ in der Karte |
| Sterne und Sternbildlinien (`src/celestial/star-data.js`, umgerechnet mit `scripts/sterne.py`) | [d3-celestial 0.7.35](https://github.com/ofrohn/d3-celestial), © 2015 Olaf Frohn | BSD-3-Clause, siehe `src/celestial/LICENSE-d3-celestial.txt` |
| Kacheln, Schriften (nur zur Laufzeit geladen) | [OpenFreeMap](https://openfreemap.org) | Attribution „OpenFreeMap © OpenMapTiles, Daten von OpenStreetMap“ |
| Kartendaten hinter den Kacheln | OpenStreetMap-Mitwirkende | ODbL |

Die Mondbilder des Labors (`fixtures/sky/`) sind Zuschnitte eigener Grafiken von Christian Köhler aus GewitterRadar (Silbermond) und Weather Station Premium (Blutmond).
Die Kartenstile (`src/styles/`) sind eigens für dieses Projekt erzeugt. Die vier Premium-Instruments-Paletten stammen aus Christian Köhlers WSP-Kartenkonzept.
Clusterregeln, Clusterfarben, Aufbau der Cluster-Bubbles und die Kennlinie der Radius-Aura folgen dem öffentlichen Repository `TheDaimos/gewitterradar` (Zweig `feature/v4.14-monitored-areas`, Commit `27b3996`), Originalentwicklung und ursprünglicher Urheber: Christian Köhler, Gemeinschaftslizenz Modell B. Die Weltübersicht (`fixtures/geo/world-*.geojson`) ist aus Natural Earth 1:50 Mio. vereinfacht (gemeinfrei).

OpenFreeMap: Die öffentliche Instanz ist laut Anbieter kostenlos, ohne Schlüssel und Abruflimit, auch kommerziell nutzbar, aber ohne Gewährleistung (Stand 24.12.2026, openfreemap.org). Der Anbieter ist austauschbar; die Offline-Karte bleibt Rückfall.

Aus dem privaten GewitterRadar-MapLibre-Labor wurde kein Quellcode übernommen.
