# Höhenquellen für 3D-Gelände

PME enthält für den Betrieb keine Höhen und ruft keine ab. Das Labor nutzt NASA SRTM30 (rund 900 m, Stufen 3–6). Für feineres Gelände liefert die Anwendung Kacheln über `dem`.

| Quelle | Raster | Lizenz | Eignung |
|---|---|---|---|
| **DGM200** (BKG, Deutschland) | 200 m | [Datenlizenz Deutschland – Namensnennung 2.0](https://gdk.gdi-de.org/geonetwork/srv/api/records/eaaa67a1-5ecb-4e57-af38-b5f1d6d57e2a); Vermerk „© GeoBasis-DE / BKG (Jahr des Datenbezugs) dl-de/by-2-0“ mit Verweisen auf BKG und Lizenz sowie Hinweis auf die Umwandlung; [Bezug](https://gdz.bkg.bund.de/index.php/default/digitales-gelandemodell-gitterweite-200-m-dgm200.html) als GRID-ASCII, rund 23 MB | **gewählt (D-38), Daten stehen noch aus**: Geländemodell, bundesweit, kleine Datenmenge, etwa Stufe 7–8 |
| DGM1 der Länder, z. B. [Niedersachsen](https://ni-lgln-opengeodata.hub.arcgis.com/) | 1 m | nach [Angabe auf dem OSM-Wiki](https://wiki.openstreetmap.org/wiki/DE:Niedersachsen/Geoportal) CC BY 4.0; vor Nutzung beim Land prüfen | Deiche, Geest, Flusstäler rund um den Standort; große Datenmenge, nur kleiner Ausschnitt |
| [Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | rund 30 m | frei, mit vorgeschriebenem Vermerk und Haftungshinweis | weltweit, aber **Oberflächenmodell**: Wald und Gebäude zählen als Höhe. Für flaches Land deshalb zweite Wahl |

Stand der Recherche: 27.12.2026. Die Lizenztexte sind vor dem Betrieb noch einmal zu lesen; das ist keine Rechtsberatung.

## Umwandeln
```bash
pip install rasterio pillow numpy
python3 scripts/dem-geotiff.py --quelle dgm200_utm32s.asc --netz EPSG:25832 --nennung "© GeoBasis-DE / BKG (2026) dl-de/by-2-0 (Daten verändert)" --ziel hoehen/ --bereich 6 51 12 55.5
python3 scripts/dem-geotiff.py --pruefen      # Selbsttest ohne Daten
```
Das Werkzeug projiziert nur um. Es weigert sich, feinere Stufen zu erzeugen, als die Quelle hergibt, und meldet Bildpunkte ohne Messwert. Selbsttest mit einer schiefen Ebene im UTM-Netz: größte Abweichung 0,23 m.

`dem.json` nennt Adresse, Kodierung, Stufen, Grenzen und Vermerk und passt unverändert in `createPremiumMap({ dem })`; nur die Kacheladresse muss vollständig sein. **Es sind noch keine feineren Höhen eingebunden**: Der Download und die Wahl des Ausschnitts gehören zum Einbau in die Anwendung.
