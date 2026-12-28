# Roadmap

| ID | Aufgabe | Status | Was fehlt |
|---|---|---|---|
| PME-000 | Repository, Regelwerk, Übergabe | REVIEW | |
| PME-001 | Core, Renderervertrag | REVIEW | |
| PME-002 | Laboratory | REVIEW | echte Geräte |
| PME-003 | 9 Kartenstile | REVIEW | Sichtprüfung mit OpenFreeMap |
| PME-004 | Bedienung, Grenzen | REVIEW | echte Touch-Geräte, Tastaturauswahl einzelner Objekte |
| PME-005 | Radius/Kamera | REVIEW | |
| PME-006 | Perspektive | REVIEW | Neigungen am Gerät wählen |
| PME-007 | Wolken, Licht, Vorhänge | REVIEW | 0.9.0 von Christian auf Android als flüssig beurteilt; Ruhe der Wolken in 0.9.1 am Gerät ansehen, Messwerte fehlen |
| PME-008 | Niederschlag präzise/weich/interpoliert, Radarkacheln DWD/OPERA | REVIEW | Sicht auf echte Kacheln in einer Anwendung |
| PME-009 | Glätte, Schnee, Nebel | REVIEW | Sichtabnahme der Embleme |
| PME-010 | Warnflächen | REVIEW | echte Meldungen; der Router nennt nur beim DWD eine Stufe, andere Meldungen ergeben keine Fläche |
| PME-011 | Hochwasser/Sturmflut | REVIEW | amtliche Abschnittsquelle; Hunte fehlt in Natural Earth |
| PME-012 | Pegel, Ganglinie, Prognosekurve | REVIEW | Abruf der Reihen im WeatherRouter |
| PME-013 | Cluster, Radien, Aura | REVIEW | Premium-Standortmarker, Eye-Hub, Kompass bleiben in GewitterRadar |
| PME-014 | Zeitmaschine, Radarverlauf | REVIEW | Rückblick über den Router (`at_time`) erproben |
| PME-015 | Adapter für WeatherRouter 1.0.7 | REVIEW | laufende Installation |
| PME-016 | Integrationsvorbereitung | REVIEW | Safari, echte Geräte; Grafikpaket der Anwendung |
| PME-017 | Wind, Temperatur | REVIEW | Sicht auf echte Felder |
| PME-018 | Synoptik, Fronten | REVIEW | Datenquelle, fachliche Sichtprüfung |
| PME-019 | Qualität, Performance, Gerätediagnose | IMPLEMENTED | Messung auf echten Geräten |
| PME-020 | Gelände in 3D | REVIEW | DGM200 im Labor eingebunden und von Christian positiv beurteilt; Anwendungen liefern eigene Höhen |
| PME-022 | Atmosphärische und Ereignisblitze | REVIEW | Sichtprüfung am Gerät; Aktivitätsstufe aus einer echten Anwendung |
| PME-023 | Celestial Engine: Sonne, Mond, Finsternis, Planeten, Sterne, Sternschnuppen | REVIEW | Christians Abnahme; Messwerte vom Gerät |
| PME-021 | Gewässer-Anwendung Weser, Hunte, Elbe | TODO | eigener Auftrag; amtliche Zuordnung Warngebiet → Uferlinie |
| PME-024 | Plattform 0.10: Integration, Versionspool, Profile, Diagnose | REVIEW | Erprobung auf VM109 durch Christian |
| PME-01 | Laboratory, A/B-Vergleich, Weather Station Premium als erste Anwendung | REVIEW | [Sichtprüfung auf VM109](docs/ABNAHMEANLEITUNG_VM109.md) |
| EXP-01 | Zentrale Registrierung | REVIEW | – |
| EXP-02 | Exportstandard, Archivprüfer | REVIEW | – |
| EXP-03 | Export2Git | REVIEW | – |
| EXP-04 | Modulare Diagnosezentrale | REVIEW | Sichtprüfung |
| EXP-05 | Einzel-, Auswahl-, Gesamtexport | REVIEW | Sichtprüfung |
| EXP-06 | Anwendungs- und Instanzdiagnose | REVIEW | Sichtprüfung |
| EXP-07 | Karten- und Gestendiagnose | REVIEW | echtes Gerät |
| EXP-08 | 3-Finger-Joe: Ursache und Behebung | REVIEW | auf dem Android-Gerät bestätigt; ausdrückliche Abnahme |
| EXP-09 | Datenschutz und Sicherheit | REVIEW | – |
| EXP-10 | Ressourcen und Lebenszyklus | REVIEW | Speicher auf echten Geräten |
| EXP-11 | Automatisierte Prüfungen | REVIEW | – |
| EXP-12 | Android-Realabnahme | IN_PROGRESS | Doppeltipp, App-Wechsel, weitere Ansichten, iPad, Desktop |
| EXP-13 | Dokumente und DEV-Toolkit | REVIEW | Realgeräte-Ergebnisse |
| PME-025 | Pilot GewitterRadar | TODO | eigener Auftrag, [Konzept](docs/KONZEPT_GEWITTERRADAR.md) |
| PME-026 | Pilot Weather Station Premium | TODO | nach PME-025, [Konzept](docs/KONZEPT_WEATHERSTATION.md) |
| PME-FUTURE-001 | Earth 3D | FUTURE | |

## Auftrag „Central Integration & Profile Platform“ 0.10 (27.12.2026)
| Paket | Hängt ab von | Status | Offen |
|---|---|---|---|
| 1 Rückfallreferenz `frozen/v0.9.2-dev` | | REVIEW | Schreibschutz in GitHub (Christian) |
| 2 Verträge, Module, Paketbau | 1 | REVIEW | |
| 3 Versionspool und Speicher | 2 | REVIEW | Langzeitbetrieb |
| 4 Profile und Updates | 3 | REVIEW | Abnahme der Profile |
| 5 Integration | 3, 4 | REVIEW | VM109 |
| 6 Registry, Handshake, Client | 2 | REVIEW | echte Anwendung |
| 7 Diagnosezentrale und Export | 5, 6 | REVIEW | Anbindung an Export2Git und DEV Tools nur vorbereitet |
| 8 Verwaltungsoberfläche | 7 | REVIEW | Sichtprüfung auf echten Geräten |
| 9 Labor als Testclient | 6 | REVIEW | |
| 10 Konzepte GR und WSP | 6 | REVIEW | Christians Entscheidung zum Pilot |
| 11 Paket, HACS, DRA | 5 | REVIEW | DRA auf VM109, HACS |

## Celestial Engine 0.9.2 (27.12.2026)
| Paket | Status | Offen |
|---|---|---|
| Sonne, Mond, Mondfinsternis mit Christians Mondbildern | REVIEW | Abnahme |
| Sterne, Sternbilder, Planeten, Milchstraße | REVIEW | Abnahme |
| Sternschnuppen in vier Stärken | REVIEW | Abnahme |
| Eigenes Modul, Herkunft je Angabe | REVIEW | |
| Gefahrenlage standardmäßig ohne Himmel | REVIEW | Sichtprüfung |
| Leistung | IMPLEMENTED | Akku, Wärme, Bildrate auf echten Geräten |

## Auftrag „Atmospheric & Lightning Refinement“ 0.9.1 (27.12.2026)
| Paket | Status | Offen |
|---|---|---|
| Bestandsschutz, Rückfallstand | REVIEW | |
| Wolkenruhe bei Kamerabewegung | REVIEW | Christians Urteil am Smartphone |
| Atmosphärische Blitze, dynamische Intensität | REVIEW | echte Aktivitätswerte einer Anwendung |
| Ereignisblitze, Erdblitz bei unbekanntem Typ | REVIEW | echte Ereignisse; Entscheidung über die Vorgabe je Anwendung |
| Gemeinsames Licht, Gelände, Wasser | REVIEW | Christians Urteil |
| Einstellungen, Labor Z01–Z11 mit Gewitterreglern | REVIEW | |
| Leistung | IMPLEMENTED | Messlauf auf echten Geräten |

## Auftrag „Real Weather, Performance & Integration Readiness“ 0.9 (27.12.2026)
| Paket | Status | Offen |
|---|---|---|
| 1 Bestandsschutz | REVIEW | |
| 2 Leistung und Speicher | IMPLEMENTED | Messung auf Grafikhardware |
| 3 Reale Wetterdaten | REVIEW | laufende Installation; keine echte Antwort gesehen |
| 4 Verbleibende Funktionen | REVIEW | feinere Höhen einbinden, Sichtabnahme |
| 5 Integrationsvorbereitung | REVIEW | Safari, iPhone, Companion-App |
| 6 Visueller Bestandsschutz | REVIEW | Christians Urteil |
| 7 Abschluss | REVIEW | gemeinsame DEV-Abnahme |

## Auftrag „Cinematic Weather & Terrain“ 0.8 (25.12.2026)
| Paket | Status | Offen |
|---|---|---|
| AP1 Ausgangslage | REVIEW | |
| AP2 Wolkenform | REVIEW | Sichtabnahme |
| AP3 Wolkenbewegung | REVIEW | Bildrate auf echten Geräten |
| AP4 Blitzeffekte | REVIEW | Quelle mit echtem Blitztyp |
| AP5 Gemeinsames Licht | REVIEW | |
| AP6 Regenvorhänge | REVIEW | echte Radarkacheln |
| AP7 Gelände | REVIEW | feinere Höhen, Quelle für den Betrieb |
| AP8 Wasser | REVIEW | Ansicht mit OpenFreeMap |
| AP9 Zeitreise und sechs Ansichten | REVIEW | echte Historie |
| AP10 Grafik und Barrierefreiheit | REVIEW | echte Touch-Geräte |
| AP11 Leistung und Lebenszyklus | IMPLEMENTED | Messung auf Grafikhardware |
| AP12 Galerie, Überarbeitungen, Übergabe | REVIEW | |
| AP13 Abschluss | REVIEW | |

## Auftrag „Next Generation“ 0.7 (24./25.12.2026)
| Paket | Status | Offen |
|---|---|---|
| Atmospheric Engine | REVIEW | echte Geräte |
| Synoptic Engine | REVIEW | Datenquelle |
| Weather Time Machine | REVIEW | echte Historie |
| Precipitation Engine | REVIEW | echte Kacheln |
| Ansichtsfamilie | REVIEW | Sichtabnahme |
| Gefahren und Küste | REVIEW | echte amtliche Daten |
| Geräteansichten | REVIEW | echte Touch-Geräte |
| Härtung, Leistung | IMPLEMENTED | Messung auf Grafikhardware |
| Vorbereitung Anwendungsadapter | IMPLEMENTED | echte Antworten |

## Auftrag „PME-002 – Atmospheric & Lightning Experience“ (24.12.2026)
Die Nummer überschneidet sich mit PME-002 oben; maßgeblich sind die Unterpakete:

| Paket | Status | Offen |
|---|---|---|
| LIGHTNING-001 Cluster-Engine | REVIEW | Sichtabnahme gegen das Original |
| ATMOSPHERE-002 Wolken | REVIEW | echte Geräte |
| LIGHTNING-FX-003 Blitze | REVIEW | |
| LAYER-004 Zeichenhierarchie | REVIEW | |
| PRECIPITATION-005 | REVIEW | Radarkacheln |
| MAPSTYLE-006 | REVIEW | OpenFreeMap ansehen |
| GEOGRAPHY-007 | REVIEW | |
| WARNINGS-008 / HYDROLOGY-009 | REVIEW | echte Daten, Pegel-Ganglinie |
| TIMELINE-010 | REVIEW | |
| GPU-011 | REVIEW | echte Geräte |
| MOBILE-012 | REVIEW | echte Geräte |
| ADAPTER-013 | IMPLEMENTED | echte Antworten |
| LAB-014 / QA-015 | REVIEW | Safari, Firefox |
