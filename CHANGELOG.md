# Änderungen

## 0.5.0-dev – 2026-12-24

- Volumenwolken (Raymarching durch 3D-Rauschen) mit Sonnenlicht, Selbstschatten, Türmen, Amboss und Bodenschatten
- Verzweigte 3D-Blitze an den gelieferten frischen Einschlägen; die Wolke leuchtet mit; höchstens zwei Impulse je 2,4 s; aus bei „Bewegung reduzieren“
- Wolken treten beim Hineinzoomen zurück; „Automatisch“ drosselt sich auf langsamen Geräten
- Simulierter Niederschlag mit natürlicher Struktur und doppelter Auflösung
- Standortmarker mit ruhigem Puls; Labor-Oberfläche überarbeitet

## 0.4.0-dev – 2026-12-24

Nach Christians Handybildern mit der OpenFreeMap-Grundkarte.

- Ortsnamen weichen Pegeln, Winter-, Wind- und Warnsymbolen
- Straßen liegen unter dem Niederschlag statt dunkel darüber
- Pegelsymbol steht mit der Spitze auf dem Messpunkt und verdeckt den Standort nicht
- Warnbeschriftungen und „Keine Daten“ haben Vorrang vor Ortsnamen
- Legende verdeckt die Quellenangabe nicht mehr

## 0.3.0-dev – 2026-12-24

Nach Christians Prüfung auf einem Android-Handy.

- Ortsnamen und Ringzahlen sind Kartensymbole und weichen Warn-, Pegel- und Blitzsymbolen aus
- Symbole werden beim Herauszoomen kleiner
- Küstensaum ohne Zacken
- Labor auf schmalen Schirmen: mehr Kartenfläche, einzeilige Zeitsteuerung, kurze Simulations- und Legendenbeschriftung
- Windströmung besser sichtbar

## 0.2.0-dev – 2026-12-24

Überarbeitung nach Christians Sichtprüfung des öffentlichen Labors.

- Rangfolge: bestätigte Gewässer-/Küstenabschnitte über Grenzen und Ringen (neuer Slot `hazard`); Niederschlag tritt unter Warnflächen zurück
- Warnflächen: Kontur und Beschriftung (Gefahrenart, Stufe); Muster erst beim Antippen (`options.patterns: 'always'` erzwingt es). Geometrie unverändert
- Niederschlag: zusätzlicher, gekennzeichneter Darstellungsmodus `smooth` (interpoliert, Labor-Standard). `precise` und `soft` unverändert
- „Keine Daten“ auf der Karte, Datenstand-Hinweise, markierte Zeitlücke, Zeitskala und Uhrzeit
- Gezeichnete Symbole für Blitze (Alter: Größe und Deckkraft), Pegel (mit Name und Wert) und Messpunkte; Zugpfeil mit Richtung und Tempo
- Wind, Wolken (in der Draufsicht nur ein Hauch), Grenzen, Standortmarker, Maßstab und Quellenangabe zurückgenommen
- Stile: Flusslinien in dunklen Themen sichtbar, Küstensaum offline, Aurora Color überarbeitet

## 0.1.0-dev (24.12.2026)
- Erste DEV-Basis: Core und Renderervertrag, neun Themen, Offline- und OpenFreeMap-Grundkarte.
- Layer: Niederschlag (Präzise/Weich), Warnflächen, Gewässerabschnitte, Pegel, Blitze, Messpunkte, Zugrichtung, Wind, stilisierte Wolken.
- Premium Map Laboratory mit Szenarien A–J, Zeitachse, Vergleich, Live-Vorschauen.
- Unit- und Browser-Prüfungen, Paketbau, CI, vorbereitete Pages-Auslieferung.
