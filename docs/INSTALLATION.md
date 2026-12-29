# Installation der Integration (DEV)

Stand 0.11.4-dev, für einen Versuch auf der **DEV-Instanz**. Nicht für Produktivsysteme. Voraussetzung: Home Assistant 2026.9.0 oder neuer; geprüft mit 2026.10.4. Keine Zusatzpakete; einen GitHub-Schlüssel braucht nur, wer Export2Git benutzt.

**Vorher ein Backup anlegen.**

## Einspielen
**Empfohlen: Deploy Relay Agent V2**, wie bei GewitterRadar und Weather Station.
1. In DRA ein Projekt anlegen: Repository `TheDaimos/premium-map-engine-dev`, Name „Premium Map Engine“. Ein Token ist nicht nötig, das Repository ist öffentlich.
2. Die empfohlene Quelle übernehmen: Zweig `PME-0.11.xx`, Kanal DEV.
3. Vorschau prüfen, Installation bestätigen, Home Assistant neu starten.

Der Zweig bekommt nur Stände, die sich in der CI in einem echten Home Assistant installieren, bedienen und entfernen ließen. Geprüft mit DRA V2 0.1.136 in einem Testsystem (`tests/ha/dra.py`).

**Ersatzweg von Hand:** `premium_map_engine-<Version>.zip` entpacken, den Ordner `custom_components/premium_map_engine` nach `/config/custom_components/` kopieren, neu starten. War die Fassung schon so eingespielt, meldet DRA „Keine Änderungen zu installieren“; das ist richtig.

**HACS:** Beschreibung liegt bei, mit HACS selbst noch nicht geprüft.

## Einrichten
1. Einstellungen → Geräte & Dienste → Integration hinzufügen → „Premium Map Engine“.
2. In der Seitenleiste erscheint **Premium Map Engine**, nur für Administratoren.
3. Übersicht öffnen. Erwartet: „Alles in Ordnung“.
4. Bereich **Laboratory** → „Testkarte starten“. Karte echt, Wetter erfunden.

**Weather Station Premium** benutzt die Engine ab 3.9.0, wenn du es dort unter Einstellungen → Kartenengine einschaltest ([Sichtprüfung](ABNAHMEANLEITUNG_VM109.md)). GewitterRadar benutzt sie ab 4.14.47 DEV, einzuschalten unter Einstellungen → Kartendarstellung → Kartenengine.

Optionen: Seitenleiste zeigen, Prüfsummen beim Start und nachts prüfen, ungenutzte Versionen nachts entfernen, Dauer des Verlaufs.

**Gelände (freiwillig):** Verwaltung → **Speicher** → „Höhendaten laden“ (37 MB, einmalig von GitHub). Ohne Internet: Inhalt von `fixtures/dem` nach `/config/.cache/premium_map_engine/terrain/` kopieren, sodass dort `dem.json` liegt, dann Home Assistant neu starten. Gezeigt wird es, wo die Anwendung einen Schalter dafür hat. Der Ordner ist nicht im Backup.

## Aktualisieren
In DRA die Quelle aktualisieren, Vorschau prüfen, installieren, neu starten. Neue Versionen kommen zum Bestand hinzu, neue Profilrevisionen stehen unter **Updates** bereit. Aktiv bleibt alles wie zuvor, bis du umschaltest.

## Diagnose
Bereich **Diagnose**, Bereiche aufklappen oder auswählen, dann „Nach Git übertragen“, „Export (JSON)“ oder „Zusammenfassung (Text)“. Zugang für Git: im selben Bereich „GitHub-Schlüssel eintragen“. Derselbe Bericht kommt über „Diagnose herunterladen“ am Integrationseintrag.

## Wenn etwas schiefgeht
| Lage | Hilfe |
|---|---|
| Module fehlen oder sind beschädigt | Hinweis unter „Reparaturen“ bestätigen oder Wiederherstellung → „Aus dem Paket reparieren“ |
| Neue Revision gefällt nicht | Profil → „Zurückrollen“ |
| Mehrere Änderungen zurücknehmen | Wiederherstellung → Sicherungen |
| Update wurde abgebrochen | der alte Stand läuft weiter; Hinweis unter „Reparaturen“ |
| Verwaltung lädt nicht | Browser-Cache der Seite leeren, dann Protokoll nach `premium_map_engine` durchsuchen |

## Vollständig entfernen
Integration unter „Geräte & Dienste“ löschen. Das entfernt Zustand, Verlauf, Sicherungen, Versionspool, Caches und abgelegte Höhendaten. Danach den Ordner `custom_components/premium_map_engine` löschen und neu starten.
