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

## D-11 · Effekte sind Darstellung, nie Daten (24.12.2026)
Wolkenform und -höhe sowie Blitzform und -höhe sind Gestaltung. Ort und Alter eines Blitzes stammen ausschließlich aus den gelieferten Daten; ohne frischen Einschlag im Bildausschnitt blitzt nichts. Lichtimpulse bleiben unter drei je Sekunde und entfallen bei „Bewegung reduzieren“. Die Symbole bleiben die verlässliche Information.

## D-12 · Cluster-Regeln aus GewitterRadar (24.12.2026)
Regeln, Farben und Maße der Cluster folgen dem öffentlichen Repository `TheDaimos/gewitterradar` (Modell B, Christian Köhler). PME setzt sie eigenständig um; die Parität ist per Test gesperrt. Das setzt voraus, dass PME ebenfalls unter Modell B steht (D-06, noch zu bestätigen).

## D-13 · Warnfüllung unter, Warnkontur über den Wolken (24.12.2026)
Eine Wolke darf keine Warnfarbe annehmen, eine Warnung nie verschwinden. Deshalb liegt nur die Kontur über der Atmosphäre.

## D-14 · Ein Blitz leuchtet live höchstens einmal (24.12.2026)
Wiederholtes Aufleuchten sähe wie neue Einschläge aus. Wiederholung gibt es nur im gekennzeichneten Labor (`effectLoop`). Historische Blitze leuchten nur im Wiedergabemodus.

## D-15 · Wiedergabe mit inhaltsbasierten Cluster-IDs (24.12.2026)
Live gilt die gedämpfte Identität des Originals. In der Wiedergabe folgt die ID aus dem ältesten Blitz, damit jeder Zeitpunkt unabhängig vom Weg dorthin gleich aussieht.

## D-16 · Qualität nach Messung (24.12.2026)
„Automatisch“ regelt nach gemessener Renderzeit. Nur Wolken werden reduziert, nie Fachinformationen.
