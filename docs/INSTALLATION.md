# Installation der Integration (DEV)

Stand 0.10.0-dev, für einen Versuch auf der **DEV-Instanz**. Nicht für Produktivsysteme. Voraussetzung: Home Assistant 2026.9.0 oder neuer; geprüft mit 2026.10.4. Keine Zugangsdaten, keine Zusatzpakete.

**Vorher ein Backup anlegen.**

## Einspielen: ein Weg genügt
**A · Paket von Hand**
1. `premium_map_engine-0.10.0-dev.zip` entpacken.
2. Den Ordner `custom_components/premium_map_engine` nach `/config/custom_components/` kopieren, etwa mit der App (früher Add-on) „Samba share“ oder „File editor“.
3. Home Assistant neu starten.

**B · Deploy Relay Agent**
`deploy-relay.json` und `deploy-relay-channel.json` liegen im Repository, gebaut nach dem Muster von GewitterRadar. Quelle: `TheDaimos/premium-map-engine-dev`, Zweig `main`. Danach neu starten. Mit DRA selbst noch nicht geprüft.

**C · HACS**
Als benutzerdefiniertes Repository vom Typ „Integration“ eintragen. Mit HACS selbst noch nicht geprüft.

## Einrichten
1. Einstellungen → Geräte & Dienste → Integration hinzufügen → „Premium Map Engine“.
2. In der Seitenleiste erscheint **Premium Map Engine**, nur für Administratoren.
3. Übersicht öffnen. Erwartet: „Alles in Ordnung“.
4. Bereich **Laboratory** → „Testkarte starten“. Zu sehen sind 42 erfundene Blitze.

GewitterRadar und Weather Station Premium benutzen die Engine **noch nicht**. Sie erscheinen als installiert, aber inaktiv.

Optionen: Seitenleiste zeigen, Prüfsummen beim Start und nachts prüfen, ungenutzte Versionen nachts entfernen, Dauer des Verlaufs.

**3D-Gelände (freiwillig):** Inhalt von `fixtures/dem` (37 MB) nach `/config/.cache/premium_map_engine/terrain/` kopieren, sodass dort `dem.json` liegt. Der Ordner ist nicht im Backup.

## Aktualisieren
Neue Fassung auf demselben Weg einspielen, neu starten. Neue Versionen kommen zum Bestand hinzu, neue Profilrevisionen stehen unter **Updates** bereit. Aktiv bleibt alles wie zuvor, bis du umschaltest.

## Diagnose
Bereich **Diagnose**, Gruppen aufklappen, „Export (JSON)“ oder „Zusammenfassung (Text)“. Derselbe Bericht kommt über „Diagnose herunterladen“ am Integrationseintrag.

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
