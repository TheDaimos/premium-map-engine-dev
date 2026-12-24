# Entscheidungen

| ID | Entscheidung | Status |
|---|---|---|
| D-01 | Keine HA-Integration, kein Dienst | vorgegeben (Masterauftrag) |
| D-02 | ES-Module ohne Pflicht-Build; MapLibre injiziert | gesetzt, änderbar |
| D-03 | MapLibre 6.6.0 wie WSP (neuer ist verfügbar; Wechsel nur gemeinsam) | gesetzt, änderbar |
| D-04 | Eigene Stilerzeugung statt Umfärben fertiger OpenFreeMap-Stile | gesetzt |
| D-05 | Offline-Grundkarte aus Natural Earth | gesetzt |
| D-06 | Lizenz: Gemeinschaftslizenz Modell B (Text aus WSP, Name ersetzt) | **von Christian zu bestätigen** |
| D-07 | Kein Quellcode aus privaten Repositories | gesetzt |
| D-08 | Warnstufe = Farbe, Gefahrenart = Muster | gesetzt |
| D-09 | Wasser in Dunkelstilen wie vorgegeben, zusätzlich Küstenlinie zur Lesbarkeit | gesetzt |

## D-10 Geglätteter Niederschlag als eigener Modus (2026-12-24)

„Weich“ behält den unveränderten Rasterkern (fachliche Sperre). Für ein ruhigeres Bild gibt es `smooth`: Interpolation zwischen Zellmitten, gleiche Abdeckung, nasse Bildpunkte bleiben nass, keine höheren Werte. Die Konturen sind Darstellung, keine Messgrenzen; `precise` zeigt das Rohraster. Labor-Standard ist `smooth`, Engine-Standard bleibt `soft`. Status: von Christian noch nicht abgenommen.
