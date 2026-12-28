# Anleitung für Christian: 3-Finger-Joe prüfen

Die Ursache ist auf deinem Gerät gemessen, 0.11.3-dev behebt sie. Diese Prüfung zeigt, ob das auf dem Gerät stimmt. Dauer: etwa 5 Minuten.

## 1 · Installieren
Backup, dann DRA: **Premium Map Engine**, Zweig `PME-0.11.xx`, Vorschau zeigt **0.11.3-dev** oder neuer → installieren, Home Assistant neu starten, App neu laden. Der GitHub-Schlüssel bleibt erhalten.

## 2 · Prüfen (Home-Assistant-App auf dem Handy)
| Schritt | Was tun | Erwartet |
|---|---|---|
| 1 | Laboratory → **Testkarte starten** → **Gestenmessung** → **Messung starten** | Feld wird klein |
| 2 | ein Finger verschiebt; zwei Finger zoomen, drehen, neigen; Doppeltipp | alles normal |
| 3 | „Öffnen“ → **Alles normal** → „Verkleinern“ | |
| 4 | **Drei-Finger-Screenshot** auf der Karte | Screenshot entsteht |
| 5 | „Öffnen“ → **Screenshot gemacht** → „Verkleinern“ | |
| 6 | Schritt 2 wiederholen | **alles wie vorher** |
| 7 | Schritte 4 und 6 noch zweimal, dazwischen einmal in eine andere App und zurück | alles wie vorher |
| 8 | „Öffnen“ → **Wieder normal** oder **Fehler ist da** → **Messung beenden** → **Nach Git übertragen** | Pfad erscheint |

Dass die Messung weiter Widersprüche zählt, ist richtig: Der Browser meldet die falschen Finger ja weiterhin, die Karte beachtet sie nur nicht mehr.

## Berichte ohne Git
„Bericht speichern“ legt die Datei in den Ordner **Downloads** des Handys, Name `pme-gesten-<Datum>-<Uhrzeit>.json`.

Das öffentliche Labor hat denselben Schutz: Steuerung → Gerätediagnose → „Gestenmessung öffnen“. Dort gibt es nur „Bericht speichern“ und „Teilen“.

## Zurück
DRA: Zweig `PME-0.10.xx` (0.10.2-dev) oder `frozen/v0.10.2-dev`. Schlüssel entfernen: Diagnose → „Schlüssel entfernen“, danach auf GitHub widerrufen.
