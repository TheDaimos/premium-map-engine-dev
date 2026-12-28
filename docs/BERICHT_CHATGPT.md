# Abschlussbericht PME 0.10.0-dev · Central Integration & Profile Platform · 27.12.2026

Christian Köhler ist Schöpfer und Projektgründer. Verfasst von Claude für Christian und die Zweitbewertung durch ChatGPT. **Status REVIEW, nichts ist abgenommen**, kein FINAL.

## 1. Ergebnis
Die Premium Map Engine lässt sich als eigene Integration in Home Assistant installieren. Sie verwaltet mehrere geprüfte Engine-Fassungen gleichzeitig, gibt jeder Anwendung ein eigenes Profil und zeigt getrennt, was bei Integration, Modulen, Profilen, Anwendungen und Browsern los ist. Fällt sie aus, zeichnet die Anwendung mit ihrer eigenen Karte weiter.

**Die Darstellung ist unverändert.** An der Engine änderte sich nur die Versionsnummer.

| Ansehen | |
|---|---|
| [Vorschau der Verwaltung](https://thedaimos.github.io/premium-map-engine-dev/lab/verwaltung.html) | aufgezeichneter Stand eines Testsystems, Testkarte echt |
| [Plattform-Prüfstand](https://thedaimos.github.io/premium-map-engine-dev/lab/plattform.html) | zwei nachgestellte Anwendungen, Störungen auf Knopfdruck |
| [Bilder](bilder/0.10.0-dev/GALERIE.md) | aus einem echten Home Assistant 2026.10.4 |

![Übersicht](bilder/0.10.0-dev/01-uebersicht.webp)

## 2. Was gebaut wurde
| Teil | Kern |
|---|---|
| Versionspool | 13 Module je Fassung, Prüfsummen, jeder Inhalt einmal; zwei Fassungen brauchen 8,7 statt 17 MB |
| Profile | neun, unveränderliche Revisionen, Vergleich, Rückfall, acht Sicherungen, Updatepolitik |
| Consumer Registry | Handshake, Lebenszeichen, Sitzungen nur im Speicher |
| Diagnosezentrale | fünf Ebenen, 30 feste Codes, Export als JSON und Text |
| Verwaltung | zehn Bereiche, Deutsch und Englisch, Desktop, iPad, Handy |
| Client und Vorlage | eine Datei zum Kopieren entscheidet über Premiumkarte oder eigene Karte |
| Paket | Zip mit Prüfsummen, Beschreibungen für HACS und DRA |

Verträge und Aufbau: [PLATTFORM.md](PLATTFORM.md). Entscheidungen D-54 bis D-59: [DECISIONS.md](../DECISIONS.md).

## 3. Drei Entscheidungen, die geprüft werden sollten
1. **Verbünde statt freier Mischung (D-55).** Der Auftrag wünscht einzeln versionierte Engines. Die Module sind einzeln versioniert und gespeichert, geladen wird aber nur eine gemeinsam geprüfte Zusammenstellung, weil sie einander direkt importieren. Eine neue Blitz-Engine bekommt also einen neuen Verbund, ohne die übrigen Module doppelt abzulegen.
2. **Jede Fassung mit eigenem MapLibre (D-57).** Mehr Datenmenge beim ersten Laden, dafür kein gegenseitiges Stören.
3. **STABLE heißt 0.9.2-dev mit Status REVIEW (D-58).** Der Kanalname sagt nichts über eine Abnahme.

## 4. GewitterRadar: Grundlage berichtigt
Zuerst war `main` (4.13.7) gelesen worden. Christian wies auf den Entwicklungsstand hin: **V4.14.46 DEV**, `feature/v4.14-monitored-areas`, Commit `27b3996`. Mit dem ersten Entwurf wäre diese Version abgewiesen worden, weil das Profil die Nummer aus dem HA-Manifest (0.25.x) erwartete. Verträge, Tests und [Konzept](KONZEPT_GEWITTERRADAR.md) beruhen jetzt auf 4.14.46; die Clusterregeln sind dort dieselben wie in 4.13. GewitterRadar ist kein Final, der Zweig ist vor dem Pilot neu zu lesen.

## 5. Prüfungen
| Reihe | Ergebnis |
|---|---|
| Verträge und Client (Python und JavaScript gleich) | 22/22 |
| Home-Assistant-Kern: Lebenszyklus, Abbruch an fünf Stellen, Reparatur, Profile, Rechte, Export | 44/44 |
| Echter Home-Assistant-Prozess mit Browser, installiert aus dem Paket | 0 Fehler |
| Labor ohne Home Assistant, acht Störungen, Rückkehr | 0 Fehler |
| Installation über das echte DRA V2 0.1.136 (28.12.) | 0 Fehler |
| Amtliche Prüfung `hassfest` | bestanden |
| Unit-Tests der Engine, Clusterparität | 122/122, 19/19 |
| Vollständige Regression der Darstellung | alle 13 Prüfreihen grün, dazu Firefox und WebKit unter Linux ([CI-Lauf 52180347046](https://github.com/TheDaimos/premium-map-engine-dev/actions/runs/52180347046); dort scheiterte nur die Einrichtung der neuen Home-Assistant-Umgebung, behoben in [Lauf 52183453660](https://github.com/TheDaimos/premium-map-engine-dev/actions/runs/52183453660)). Der Engine-Code ist seither unverändert |

Unterwegs gefunden und behoben: Kennung einer fremden Anwendung stand im Export; eine Prüfdatei legte die CI lahm; eine zurückgerollte Revision wurde wieder als Neuerung angeboten.

## 6. Grenzen
- **Nichts lief auf VM109, über HACS oder in GewitterRadar und Weather Station.** Beide Anwendungen sind nur nachgestellt. In ihren Repositories wurde nichts verändert.
- Alle Browserprüfungen mit Software-Grafik. Bildrate, Akku, Wärme, Safari, iPhone, iPad und Edge bleiben offen, ebenso alle Punkte aus 0.9.x.
- Grafikspeicher und GPU-Zeit stehen als „nicht verfügbar“, solange die Anwendung keinen eigenen Messwert übergibt.
- Export2Git und DEV Tools: Der Export trägt einen passenden Umschlag, die Anbindung selbst fehlt. Versendet wird nichts.
- Englische Verwaltung: Bezeichnungen übersetzt, einzelne Detailtexte noch deutsch.
- Premiumkarte in GewitterRadar: überwachte Orte mit eigenen Radien und eine Straßenkarte ohne fremden Kachelserver fehlen noch.
- Zweig `frozen/v0.9.2-dev` ist angelegt, sein Schreibschutz nicht. Das kann nur Christian in GitHub einschalten.

## 7. Nächster Schritt
Christian installiert über DRA auf VM109 ([Anleitung](INSTALLATION.md)) und startet dort die Testkarte. Danach eigener Auftrag für den Pilot mit GewitterRadar.

Belege je Punkt: [Abnahmematrix 0.10](ABNAHME_0.10.md) · Vorgänger: [Bericht 0.9.2](BERICHT_0.9.2.md)
