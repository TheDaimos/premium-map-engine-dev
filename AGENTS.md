# Regeln für alle Agenten (Claude, Codex, ChatGPT)

Christian Köhler ist Schöpfer und Projektgründer. Sprache der Doku: Deutsch.

## Schreibbereich
- Geschrieben wird **nur** in `TheDaimos/premium-map-engine-dev`. WSP, WeatherRouter, GewitterRadar und Labore: nur lesen.
- Keine Änderungen an Home Assistant, VM101, VM109 oder DRA. Keine Integration in Anwendungen ohne eigenen Auftrag.
- Kleine Commits, regelmäßig pushen, Remote prüfen. Kein Force-Push. Keine FINAL-Veröffentlichung.

## Architektur (verbindlich)
- Reine Frontend-Bibliothek: keine HA-Integration, kein Add-on, kein Dienst, kein CDN-Zwang.
- MapLibre wird injiziert. ES-Module ohne Pflicht-Build.
- WeatherRouter beschafft Daten, die Anwendungen bewerten, PME zeichnet. Keine Provider-Abrufe in PME.
- Der Beobachtungsradius ändert nie Kamera oder sichtbare Wetterdaten.

## Fachliche Sperren (durch Tests abgesichert)
- Keine Warnung aus fehlenden Daten; amtliche Geometrien unverändert.
- Keine Flächen aus Einzelmesspunkten.
- Gewässerlinien nur mit amtlicher Grundlage (`basis`).
- Weichzeichnung nie in Gebiete ohne Abdeckung; Kern unverändert.
- Wolken sind stilisiert und tragen keine Höhenangaben.
- Wolkenarten sind grafische Profile, nie aus Wetterdaten abgeleitet. Vorhänge nur aus geliefertem Niederschlag.
- Kein Blitz geht verloren oder zählt doppelt; Gefahrenblitze verschwinden nie in einem Cluster; Rot nur bei aktueller Gefahr nach Vorgabe der Anwendung.
- Clusterregeln nur mit Paritätstest gegen GewitterRadar ändern.
- Kein Lichteffekt ohne Lieferung: Ereignisblitze nur zu gelieferten Ereignissen mit Ort, atmosphärische Blitze nur bei gelieferter, gültiger Gewitteraktivität und nur in gelieferten Wolken. Historie leuchtet nur im gekennzeichneten Wiedergabemodus.
- Atmosphärische Blitze sind Illustration: keine Wirkung auf Zählung, Cluster, Gefahr, Warnungen, Historie oder Einschlagorte; sie sind im Bild als Illustration benannt.
- Der Blitztyp kommt nur aus der Quelle. Ein Erdblitz bei unbekanntem Typ ist abschaltbare Illustration (Vorgabe an, D-45) und entsteht nie bei „Wolke“ als Quellenangabe.
- Himmel (`src/celestial/`): Stand von Sonne, Mond, Planeten und Sternen ist Berechnung; Funkeln, Sternschnuppen, Größen und Höhen im Bild sind Illustration. Nichts davon ist eine Messung, nichts beeinflusst Wetterdaten oder Warnungen. In „Gefahrenlage“ bleibt er standardmäßig aus (D-53).
- Messung, Berechnung und Illustration sind immer unterscheidbar (`CELESTIAL_BASIS`, `semantics`).
- Simulationsdaten sind dauerhaft sichtbar gekennzeichnet.

## Öffentliches Repository
Keine echten Standorte, keine Diagnosen/Exporte, keine Geheimnisse, keine privaten Quelltexte oder nicht freigegebenen Grafiken.

## Status
TODO → IN_PROGRESS → IMPLEMENTED → REVIEW → ACCEPTED. ACCEPTED vergibt nur Christian. Simuliert geprüft ist nicht abgenommen.
