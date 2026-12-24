# PME · Designmaster 0.7 · Atmospheric / Synoptic / Time Machine / Precipitation
24.12.2026 · Entwurf für DEV, nicht abgenommen. Christian Köhler ist Schöpfer und Projektgründer. Ausgangspunkt: PME 0.6.0-dev, Commit 486181a3c075b013b008506bf3964e09bd2c59ea. 
**Leitbild: eine meteorologische Karte, die sich wie ein lebendiges, hochwertiges Wetterinstrument anfühlt.** Vier kombinierbare Engines, eine gemeinsame Render- und Datenarchitektur. Keine zusätzliche HA-Installation. GewitterRadar und WSP bleiben eigenständige Produkte.

## Referenzen – bitte in voller Auflösung ansehen
Alle sieben Bilder sind eigens erstellte illustrative Designziele mit fiktiven Daten; keine Screenshots der Engine, kein meteorologischer Nachweis, kein Produktionsasset. Maßstab, Orte, Licht, Höhen und Zahlen sind nicht reale Daten. CI soll die gestalterischen Eigenschaften im eigenen Rendering nachweisen, nicht die Bilder als Textur oder Hintergrund einbauen.
| Konzept | Vorlage | Zentrale Anforderung |
|---|---|---|
| Atmospheric | [01](bilder/01-atmospheric-engine.png) | Plastische Wolkentürme, Schichten, dunkle Basis, Streulicht, räumliche Tiefe, Cluster |
| Synoptic | [02](bilder/02-synoptic-engine.png) | Meteorologische Übersicht, Druck, Fronten, Wind, klare Geografie |
| Weather Time Machine + Atmospheric | [03](bilder/03-weather-time-machine.png) | Zeitreise mit konsistenten Wolken, Ereignissen, Historie und Prognose |
| Precipitation | [04](bilder/04-precipitation-engine.png) | Identischer Ausschnitt, getrennte Darstellungsmodi, valide Abdeckung |
| Wolkenprofile | [05](bilder/05-atmospheric-profile-study.png) | Vier kontrastierende Silhouetten und Schichtungen |
| GewitterRadar View Family | [06](bilder/06-gewitterradar-view-family.png) | Sechs kompakte Kartenmodi im selben Design |
| Night & Coastal Hazard | [07](bilder/07-night-and-coastal-hazards.png) | Lokales Aufleuchten, Warnkonturen, abschnittsgenaue Sturmflutlinien |

![Atmospheric](bilder/01-atmospheric-engine.png)
![Synoptic](bilder/02-synoptic-engine.png)
![Time Machine](bilder/03-weather-time-machine.png)
![Precipitation](bilder/04-precipitation-engine.png)
![Wolkenprofile](bilder/05-atmospheric-profile-study.png)
![GewitterRadar View Family](bilder/06-gewitterradar-view-family.png)
![Night & Coastal Hazard](bilder/07-night-and-coastal-hazards.png)

[Monster-Auftrag für Claude](CLAUDE_MASTERPROMPT.md) · [Detailentwurf](ENGINE_DESIGN.md) · [Abnahme- und Prüfmatrix](ACCEPTANCE_MATRIX.md).

## Zielbild für GewitterRadar
Wahlweise klassische bestehende Karte (unverändert), Storm/Atmospheric 3D, Niederschlag, Synoptik, Gefahrenlage und Zeitreise; die letztere kann mit jeder fachlich kompatiblen Ansicht kombiniert werden. Modi werden optional über einen Adapter angeboten, nie durch Austausch bestehender Benutzerpräferenzen erzwungen. Clusterregeln, Auswahl, Blitzidentität und Gefahrenpriorität bleiben originär GR. Eine Karte, eine Engine-Instanz pro sichtbarer Karte, Layerwechsel statt vieler gleichzeitig rechnender Karten. WSP ohne WR bleibt voll funktionsfähig; WSP PRO nutzt vorhandene WR-Daten über den Consumer. Kein produktiver Einbau in diesem Auftrag.

## Reihenfolge
1. Baseline, Datenverträge und Rendering-Lifecycle.
2. Atmospheric Hero, Precipitation Ground Truth, dann beides kombinieren.
3. Synoptic, Time Machine, integrierte Ansichtsprofile.
4. Delta-Tests, Browser-/Gerätebelege, Gallery und Handoff. Keine FINAL-Veröffentlichung.

Alle sieben Original-PNGs: 1672 × 941 Pixel, generierte Konzeptkunst (ChatGPT), 24.12.2026. [SHA-256](bilder/SHA256SUMS). 4×-Produktionsgrafiken müssen separat erzeugt und nachgewiesen werden; diese Illustrationen sind keine 4×-Runtime-Grafiken. Die Bilder enthalten keine HA-Exporte oder echten privaten Standorte.
