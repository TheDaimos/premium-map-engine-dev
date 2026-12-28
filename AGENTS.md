# Regeln für alle Agenten (Claude, Codex, ChatGPT)

Christian Köhler ist Schöpfer und Projektgründer. Sprache der Doku: Deutsch.

## Schreibbereich
- Geschrieben wird in `TheDaimos/premium-map-engine-dev`. Ausnahme seit Auftrag PME-01 (28.12.2026): Weather Station Premium DEV, nur Zweig `WSP-3.9.xx` und nach deren `AGENTS.md`. Ausnahme seit dem Auftrag vom 28.12.2026, 12:26: `Project-Log-And-Export` (Registrierung, Standard, Prüfer) und `home-assistant-dev-toolkit` (Dokumentation). Beide sind privat: ihre Inhalte nie hierher übernehmen. WeatherRouter, GewitterRadar, Labore und alle FINAL-Repositories: nur lesen.
- Keine Änderungen an VM101, VM109 oder DRA und keine automatische Installation. Kein Einbau in Anwendungen ohne eigenen Auftrag.
- Anwendungen immer am **aktuellen Entwicklungszweig** lesen, nicht an `main` (GewitterRadar: zurzeit `feature/v4.14-monitored-areas`). Beide sind in Entwicklung, nicht FINAL.
- Kleine Commits, regelmäßig pushen, Remote prüfen. Kein Force-Push. Keine FINAL-Veröffentlichung.

## Architektur (verbindlich)
- Die Engine (`src/`) bleibt eine reine Frontend-Bibliothek ohne Home Assistant, ohne Dienst, ohne CDN-Zwang. Sie importiert nie aus `platform/` oder `custom_components/`.
- Die Plattform (`contracts/`, `platform/`, `custom_components/premium_map_engine/`, seit 0.10) verwaltet und liefert aus. Gezeichnet wird nur im Browser. Verträge: `docs/PLATTFORM.md`.
- Modulversionen sind unveränderlich: Inhalt geändert heißt neue Version in `contracts/modules.json`. Nach jeder Änderung an `src`, `contracts`, `platform/client`: `scripts/build_platform.py --publish` und `scripts/platform_vectors.py`.
- Regeln stehen doppelt, in `contract.py` und `evaluate.js`. Immer beide ändern, die gemeinsamen Prüffälle halten sie gleich.
- Kein Profil mischt Module frei; nur geprüfte Verbünde. Neue Module gelangen nie von selbst in STABLE.
- Ausgeliefert wird über DRA: Zweig der Versionslinie (`deploy-relay-channel.json`), nur von der CI bewegt. Ändert sich die Integration, zuerst `scripts/delivery.py version <neu>`.
- Diagnosecodes ändern nie ihre Bedeutung. Nicht Messbares heißt „nicht verfügbar“.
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
Keine echten Standorte, keine Diagnosen/Exporte echter Systeme, keine Geheimnisse, keine privaten Quelltexte oder nicht freigegebenen Grafiken.

## Status
TODO → IN_PROGRESS → IMPLEMENTED → REVIEW → ACCEPTED. ACCEPTED vergibt nur Christian. Simuliert geprüft ist nicht abgenommen.
