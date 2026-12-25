# PME 0.8 · Cinematic Weather & Terrain · Designmaster
25.12.2026 · Christian Köhler ist Schöpfer und Projektgründer. **DEV-Entwurf, nicht abgenommen.** Ausgangsstand PME 0.7.0-dev: cdde5e2d3ba2b51f65d85b584ac39b209a32fe9a. Nur Dokumentation und Konzeptgrafiken in diesem Commit.

## Auftrag
Die 0.7 hat eine solide Architektur, zehn Wolkenprofile, sechs Lichtstimmungen, sechs Ansichten, Synoptik, Zeitreise und neue Relief-Schummerung. Nun sollen Wolken **lebendig statt starr** wirken, auch innerhalb der Wolke aufleuchten und sich optisch in das Gelände einfügen. Das ist eine qualitative Weiterentwicklung, kein Neubau auf Kosten der bisher bewiesenen Fachsperren.

1. [Vollständiger Monsterprompt für Claude](CLAUDE_MASTERPROMPT.md)
2. [Technische und gestalterische Spezifikation](ENGINE_DESIGN.md)
3. [Prüf- und Abnahmematrix](ACCEPTANCE_MATRIX.md)

## Neue Konzeptbilder
Alle Bilder sind generierte, fiktive Illustrationen und keine Rendernachweise oder Livewetter. **Nicht als statische Runtime-Hintergründe oder Produktionsgrafiken verwenden.** Datenvertrag und AGENTS.md haben bei Abweichungen Vorrang.

### 08 · Lightning in, between and below clouds
![Blitzformen](bilder/08-lightning-inside-clouds.png)
Drei illustrative Varianten in derselben Gewitterlage. Links lokal aus dem Volumen leuchtende Wolken mit teilweise verdecktem Kanal, Mitte ein seitlicher, von Wolken teilweise verdeckter Kanal, rechts ein Bodenkanal. Live niemals aus einem unklassifizierten Ereignis einen vermeintlich gemessenen Blitztyp machen; diffuse, als illustrativ gekennzeichnete Impulse genügen. Kein optischer Effekt ohne übergebenes Ereignis.

### 09 · Cinematic Weather & Terrain
![Wetter, Gelände und Licht](bilder/09-cinematic-terrain-and-light.png)
Lebendige zusammenhängende Wolkentürme, faseriger Amboss, gedämpfte dunkle Wolkenbasis, sanfte Niederschlagsvorhänge, lokale Innenbeleuchtung, georeferenziertes Relief und eingebettete Gewässer mit Reflexion. Die fiktive Landschaft ist **kein** Ziel, Norddeutschland bergig zu machen. Ziel ist eine konsistente und natürliche Kartografie mit echten Höhendaten und neutraler Schummerung als Fallback.

### 10 · Organic Cloud Motion
![Organische Wolkenbewegung](bilder/10-organic-cloud-motion.png)
Sequenz derselben stilisierten Szene: kontinuierliche kleine Veränderungen der Oberflächenstruktur und des Ambosses über 30 Sekunden, **keine gemessene Veränderung**. Die Animation bleibt bei fixen Daten geografisch ortsfest; fachliche Entwicklung nur aus gelieferten Frames. Das Bild dient als Bewegungsrichtung, nicht als Keyframe-Textur.

## Vorhandene Konzeptbilder weiter verbindlich
[PME 0.7 Designmaster mit Bildern 01–07](../PME-0.7/README.md)
- [01 Atmospheric Hero](../PME-0.7/bilder/01-atmospheric-engine.png): Makroformen, Beleuchtung, Wolkenphysik-inspirierte Tiefe.
- [02 Synoptic](../PME-0.7/bilder/02-synoptic-engine.png): Daten- und Lesbarkeit, kein visueller Rückschritt.
- [03 Weather Time Machine](../PME-0.7/bilder/03-weather-time-machine.png): kombinierte Szene und Zeitachse.
- [04 Precipitation](../PME-0.7/bilder/04-precipitation-engine.png): visuell eindeutig verschiedene Modi bei unveränderten Daten.
- [05 Wolkenprofile](../PME-0.7/bilder/05-atmospheric-profile-study.png): unterscheidbare Silhouetten.
- [06 GewitterRadar View Family](../PME-0.7/bilder/06-gewitterradar-view-family.png): sechs wählbare Modi, kompakte mobile Ansicht.
- [07 Night & Coastal Hazard](../PME-0.7/bilder/07-night-and-coastal-hazards.png): lokale Blitze und offizielle Gefahrenebenen.

## Ist-Vergleich (0.7)
[Atmospheric Ziel/Ist](../../bilder/0.7.0-dev/konzeptvergleich/01-atmospheric-engine.jpg) · [Vorher/Nachher](../../bilder/0.7.0-dev/vergleich/10-vorher-nachher-gewitter.jpg) · [Nachtblitz](../../bilder/0.7.0-dev/atmosphaere/07-nachtblitz.jpg) · [Wolkenprofile](../../bilder/0.7.0-dev/vergleich/01-profile.jpg) · [Zeitreise Ziel/Ist](../../bilder/0.7.0-dev/konzeptvergleich/03-weather-time-machine.jpg) · [Synoptik](../../bilder/0.7.0-dev/synoptik/02-tief-platin.jpg) · [Radar](../../bilder/0.7.0-dev/vergleich/05-niederschlag.jpg) · [Mobile Familie](../../bilder/0.7.0-dev/konzeptvergleich/06-gewitterradar-view-family.jpg) · [Gefahren](../../bilder/0.7.0-dev/gefahren/01-kueste-nacht.jpg).

**Beobachtung aus Sichtprüfung:** großer Fortschritt in 0.7. Hero wirkt noch mit vielen gleichförmigen Quellungen, teils fast schwarzer Basis, abrupter Horizont, farbigen streifenartigen Vorhängen. Karte flach und wenig Materialtiefe; bei hoher Clusterdichte Überlagerungen. Synoptische Ansicht schon sehr gut. Gearbeitet wurde bisher anhand Simulation und Software-WebGL; Geräteabnahme und live Quellen nicht belegt.

Originale PNGs: jeweils 1672 × 941 Pixel, eigens generierte Konzeptkunst (ChatGPT), keine Runtime-Grafiken. [SHA-256](bilder/SHA256SUMS). Alle drei Bilder enthalten fiktive Geografie und illustratives Wetter; keine realen Geräte- oder Privatdaten.
