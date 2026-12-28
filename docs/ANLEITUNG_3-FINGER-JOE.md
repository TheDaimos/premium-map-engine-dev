# Anleitung für Christian: 3-Finger-Joe aufzeichnen

Dauer: etwa 15 Minuten, auf dem Android-Gerät, auf dem der Fehler auftritt. Ziel ist **eine** zusammenhängende Messung: normal → Screenshot → Fehler → Wiederherstellung. Behoben ist der Fehler in 0.11.0-dev noch **nicht**; diese Messung entscheidet, wie er behoben wird.

## 1 · Installieren
1. Backup von VM109.
2. DRA: **Premium Map Engine**, Zweig `PME-0.11.xx`, Vorschau zeigt **0.11.2-dev** oder neuer → installieren, Home Assistant neu starten, App neu laden.

Wer erst PME-01 mit 0.10.2 prüfen will: Zweig `PME-0.10.xx` bleibt dafür unverändert. 0.11.0 enthält alles aus 0.10.2, die Engine ist dieselbe.

## 2 · Export2Git einrichten (einmal)
1. GitHub → Settings → Developer settings → **Fine-grained tokens** → neuer Schlüssel: nur Repository `TheDaimos/Project-Log-And-Export`, Berechtigung **Contents: Read and write**.
2. Premium Map Engine → **Diagnose** → **GitHub-Schlüssel eintragen** → **Prüfen und speichern**. Ein Schlüssel, mit dem DRA oder WeatherRouter schon dorthin exportieren, passt auch. Gespeichert wird nur, wenn das Repository erreichbar, privat und beschreibbar ist.

Ohne diesen Schritt geht es auch: „Bericht speichern“ legt die Messung in den Ordner **Downloads** des Handys, Name `pme-gesten-<Datum>-<Uhrzeit>.json`. Zu finden in „Dateien“ → Downloads. „Teilen“ (nur in Browsern wie Chrome) gibt sie direkt an eine andere App.

**Mit 0.11.0 gespeichert und nicht gefunden?** Die Home-Assistant-App hat den Namen durch Zufallszeichen ersetzt. In „Dateien“ → Downloads nach Datum sortieren; es ist eine Datei wie `3f2a91c4-….json`. Ab 0.11.1 stimmt der Name.

## 3 · Messen (Home-Assistant-App auf dem Handy)
| Schritt | Was tun |
|---|---|
| 1 | Premium Map Engine → Laboratory → **Testkarte starten** |
| 2 | **Gestenmessung** → **Messung starten**. Das Feld wird klein, die Aufzeichnung läuft |
| 3 | Mit einem Finger verschieben, mit zwei Fingern zoomen, drehen, gemeinsam nach oben und unten schieben (Neigung), Doppeltipp |
| 4 | „Öffnen“ → **Alles normal** → „Verkleinern“ |
| 5 | **Drei-Finger-Screenshot** auf der Karte |
| 6 | „Öffnen“ → **Screenshot gemacht** → „Verkleinern“ |
| 7 | Dieselben Gesten wie in Schritt 3, vor allem ein Finger in alle Richtungen |
| 8 | Fehler sichtbar: „Öffnen“ → **Fehler ist da** → **Gesten der Karte neu starten** → „Verkleinern“ → wieder ein Finger |
| 9 | Geht es danach wieder: **Wieder normal**. Geht es nicht: nichts drücken, das ist genauso aufschlussreich |
| 10 | Zu einer anderen App wechseln und zurück, noch einmal ein Finger |
| 11 | „Öffnen“ → **Messung beenden** → **Nach Git übertragen** |

Bitte dazu schreiben: Handy-Modell, ob in der App oder in Chrome, und ob Schritt 8 geholfen hat. Tritt der Fehler nicht auf, Schritte 5 bis 7 bis zu fünfmal wiederholen.

**Auch im öffentlichen Labor:** Steuerung → Gerätediagnose → „Gestenmessung öffnen“. Dort gibt es nur „Bericht speichern“ und „Teilen“, weil diese Seite nichts nach GitHub übertragen kann.

## 4 · Was die Messung unterscheidet
| Beobachtung | Bedeutung |
|---|---|
| Schritt 8 hilft dauerhaft | der Zustand hing in der Karte; Wiederherstellung über ihre öffentlichen Schalter genügt |
| Schritt 8 hilft nicht | der Browser meldet weiter Finger, die niemand auflegt; dann braucht es eine Ersatzsteuerung für genau diesen Zustand |
| keine Widersprüche, Fehler trotzdem da | andere Ursache; die Aufzeichnung zeigt, welche Geste die Karte begonnen hat |

## Zurück
DRA: Zweig `PME-0.10.xx` (0.10.2-dev) oder `frozen/v0.10.2-dev`. Schlüssel entfernen: Diagnose → „Schlüssel entfernen“, danach auf GitHub widerrufen.
