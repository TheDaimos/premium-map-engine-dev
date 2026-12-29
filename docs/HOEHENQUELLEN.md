# Höhenquellen für 3D-Gelände

Das Paket enthält keine Höhen. In Home Assistant lädt sie die Verwaltung auf Knopfdruck (Speicher → „Höhendaten laden“, 37 MB, Verzeichnis `contracts/terrain.json`), sonst ruft PME keine ab. Es sind dieselben Kacheln wie im Labor. Dieses nutzt für Deutschland das DGM200 des BKG (200 m) und außerhalb NASA SRTM30 (rund 900 m), Stufen 3–8, 37 MB. Vorher und nachher: [Schwarzwald](bilder/nach-0.9/gelaende-vorher-nachher-schwarzwald.jpg), [Harz](bilder/nach-0.9/gelaende-vorher-nachher-harz.jpg). Für feineres Gelände liefert die Anwendung Kacheln über `dem`.

| Quelle | Raster | Lizenz | Eignung |
|---|---|---|---|
| **DGM200** (BKG, Deutschland) | 200 m | [Datenlizenz Deutschland – Namensnennung 2.0](https://gdk.gdi-de.org/geonetwork/srv/api/records/eaaa67a1-5ecb-4e57-af38-b5f1d6d57e2a); Vermerk „© GeoBasis-DE / BKG (Jahr des Datenbezugs) dl-de/by-2-0“ mit Verweisen auf BKG und Lizenz sowie Hinweis auf die Umwandlung; [Bezug](https://gdz.bkg.bund.de/index.php/default/digitales-gelandemodell-gitterweite-200-m-dgm200.html) als GeoTIFF oder GRID-ASCII | **im Labor eingebunden (D-38)**: Geländemodell, bundesweit, bis Stufe 8 |
| DGM1 der Länder, z. B. [Niedersachsen](https://ni-lgln-opengeodata.hub.arcgis.com/) | 1 m | nach [Angabe auf dem OSM-Wiki](https://wiki.openstreetmap.org/wiki/DE:Niedersachsen/Geoportal) CC BY 4.0; vor Nutzung beim Land prüfen | Deiche, Geest, Flusstäler rund um den Standort; große Datenmenge, nur kleiner Ausschnitt |
| [Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) | rund 30 m | frei, mit vorgeschriebenem Vermerk und Haftungshinweis | weltweit, aber **Oberflächenmodell**: Wald und Gebäude zählen als Höhe. Für flaches Land deshalb zweite Wahl |

Stand der Recherche: 27.12.2026. Die Lizenztexte sind vor dem Betrieb noch einmal zu lesen; das ist keine Rechtsberatung.

## Umwandeln
```bash
pip install rasterio pillow numpy
python3 scripts/dem-geotiff.py --quelle dgm200_utm32s.asc --netz EPSG:25832 --nennung "© GeoBasis-DE / BKG (2026) dl-de/by-2-0 (Daten verändert)" --ziel hoehen/ --bereich 6 51 12 55.5
# Kacheln des Labors: DGM200 zuerst, SRTM30 füllt nur die Lücken
python3 scripts/dem.py ORDNER_SRTM30 srtm30.tif
python3 scripts/dem-geotiff.py --quelle dgm200_utm32s.tif srtm30.tif --nennung "…" --ziel fixtures/dem --bereich 3 44 17 57 --stufen 3 8 --rundung 0.25   # danach Vermerk mit Verweisen in dem.json setzen
python3 scripts/dem-geotiff.py --pruefen      # Selbsttest ohne Daten
```
Das Werkzeug projiziert nur um. Es weigert sich, feinere Stufen zu erzeugen, als die Quelle hergibt, und meldet Bildpunkte ohne Messwert. Selbsttest mit einer schiefen Ebene im UTM-Netz: größte Abweichung 0,23 m.

`dem.json` nennt Adresse, Kodierung, Stufen, Grenzen und Vermerk und passt unverändert in `createPremiumMap({ dem })`; nur die Kacheladresse muss vollständig sein. 

Nachgemessen gegen die Originaldatei an 20.000 zufälligen Orten in Deutschland: mittlere Abweichung 0,01 m, Hälfte der Orte unter 0,8 m, 95 % unter 10 m; im Flachland unter 60 m Höhe 95 % unter 2 m. Größte Einzelabweichung 144 m an steilen Hängen, weil das Kachelraster anders liegt als das Messraster.

**Grenzen:** 200 m zeigen Täler, Höhenzüge und Geest, aber keine Deiche. An der Landesgrenze stoßen beide Quellen ohne Angleichung aneinander; im Hochgebirge weichen sie örtlich um mehrere hundert Meter voneinander ab. In den geprüften Ansichten der Alpengrenze ist keine Stufe zu sehen. Ein Tippen genau auf einen schmalen Gipfel kann den Ort dahinter liefern, weil MapLibre den Sehstrahl in festen Schritten abtastet (Zugspitze: 3,4 km); die Auswahl von Blitzen und Clustern ist davon nicht betroffen. Anwendungen liefern ihre Höhen weiterhin selbst, das Paket enthält keine.
