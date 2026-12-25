# Adapter

Adapter wandeln Daten einer Anwendung in PME-Ebenen. Sie holen nichts ab und bewerten nichts. Rückgabe: `{ reference?, radii?, layers, rejected }`; `rejected` nennt jeden nicht darstellbaren Eintrag mit Grund. `applyAdapted(map, ergebnis)` legt Ebenen an oder aktualisiert sie.

| Adapter | Eingang (Kurzform) | Ergebnis | Geprüft |
|---|---|---|---|
| `fromGewitterRadar` | `home`, `radii`, `profile`, `grouped`, `now`, `replay`, `strikes[{id,lat,lon,firstSeen,distance?,danger?,strikeType?,cloudId?,cloudIds?,to?}]` | Ebene `lightning`, Radien, Bezugsort | Unit-Test |
| `fromWeatherStation` | `station`, `radiusKm`, `radar`, `radarMeta`, `warnings`, `stations`, `gauges` | Niederschlag, Warnungen, Punkte, Pegel | Unit-Test |
| `fromWeatherStationPro` | zusätzlich `lightning`, `wind`, `windField`, `motion`, `sections` | alle Ebenen | Unit-Test |
| `fromWeatherRouter` | `fields[{kind:'precipitation_rate',grid,provider,health,validAt,…}]` | Niederschlag mit Quellenzustand | Unit-Test |
| `synopticToLayer` | Frame laut [API](API.md#synoptischer-frame) | Ebene `synoptic`; ungültige Angaben in `rejected` | Unit-Test |
| `gaugesToLayer` | Pegelliste mit Einheit, Bezug, Messzeit | Ebene `gauges`, Aktualität | Unit-Test |
| `pegelonlineToGauges` | geladene Stationsliste der PEGELONLINE-REST-API v2 | Pegelliste | Feldnamen laut [Dokumentation](https://www.pegelonline.wsv.de/webservice/dokuRestapi), **nicht an einer Live-Antwort** |

**Blitztyp:** `strikeType` (`ic`, `cc`, `cg`) und die Wolkenzuordnung werden nur weitergereicht, wenn die Quelle sie liefert. Ohne Typ zeigt PME höchstens diffuses Leuchten in einer gelieferten Wolke. Eine Quelle, die nur Ort und Zeit nennt, liefert keinen Typ; die Anwendung darf ihn nicht schätzen.

**Gefahrenfall Hochwasser:** `stateMnwMhw` von PEGELONLINE beschreibt die Lage zu langjährigen Mittelwerten. Er ist keine Warnung und färbt nie einen Gewässerabschnitt.

## Quellenverträge Gewässer (vorbereitet, nicht angebunden)
| Quelle | Liefert | In PME | Offen |
|---|---|---|---|
| WSV / PEGELONLINE | Wasserstände an Messstellen | `gauges` | Live-Antwort prüfen |
| BSH | Sturmflutwarnung und Wasserstandsvorhersage je Küstengebiet | `warnings`, `water-sections` mit `basis: official_warning` | Datenzugang, Gebietszuordnung |
| NLWKN und andere Landesdienste | Warnlage je Flussgebiet | `water-sections` mit `basis: official_section` | amtliche Zuordnung Gebiet → Linie |

Ohne amtliche Zuordnung zeigt PME nur die Messstelle.

---

## WeatherRouter (nicht an echten Antworten geprüft)
`fromWeatherRouter` nimmt eine hier festgelegte, neutrale Form an. Die Übersetzung der Router-Antwort gehört in die Anwendung; der Router bleibt allein für Providerwahl, Frische und Rückfall zuständig. Interne Befehle und Feldnamen des privaten Repositorys stehen hier bewusst nicht.

| Neutrale Angabe | PME | Was der Router dafür liefern muss |
|---|---|---|
| `precipitation_rate` | `precipitation` | Rate in mm/h als Gitter oder aneinanderpassende Kacheln, Abdeckungsmaske, eigener Wert für „kein Echo“ |
| `synoptic` | `synoptic` | Druck auf Meereshöhe als Gitter, optional Temperatur und Wind; Lauf, Gültigkeit, Quelle |
| Fronten | `synoptic.fronts` | Linien mit Typ **und Zugseite** aus einer amtlichen oder freigegebenen Analyse |
| Zeitreihen | `createTimeMachine` | Gültigkeit, Lauf und Empfangszeit je Bild |
| Zugbahnen | `track` | beobachtete Punkte mit Zeit; Prognose und Unsicherheit nur, wenn berechnet |

## Fehlende produktive Daten
| Für | Fehlt | Bis dahin |
|---|---|---|
| Synoptik | geprüftes Druckfeld, freigegebene Frontenanalyse mit Zugseite | Ansicht gesperrt, Labor mit Simulation |
| Storm 3D | Vorgabe der Anwendung, wo welche Wolkenart gezeigt wird | keine Wolken; PME leitet nichts ab |
| Radar | Gitter oder Kacheln in mm/h, Abdeckung | nur Gitter |
| Küste/Fluss | amtliche Zuordnung Warnung → Linie | Warnfläche oder Pegel |
| Zeitreise | gespeicherte Bilder mit Empfangszeit | nur vorhandene Historie |
