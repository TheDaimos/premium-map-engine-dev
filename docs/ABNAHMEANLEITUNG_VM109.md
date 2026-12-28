# Sichtprüfung auf VM109 (PME-01)

Dauer: etwa 20 Minuten. Reihenfolge einhalten. Jeder Schritt lässt sich zurücknehmen.

## 1 · Einspielen über DRA
1. Backup von VM109.
2. **Premium Map Engine**, Zweig `PME-0.10.xx`: Vorschau zeigt **0.10.2-dev** → installieren.
3. **Weather Station Premium**: Quelle von Hand auf Zweig **`WSP-3.9.xx`** stellen (bisher `WSP-3.8.xx` oder `develop/v3.8`). Nicht „main“ nehmen, auch wenn DRA es vorschlägt: Dort liegt ein älterer Stand. Vorschau zeigt **3.9.0** → installieren.
4. Home Assistant neu starten, danach im Browser und in der App neu laden.

Beide sind voneinander unabhängig. Die Reihenfolge PME zuerst erspart nur einen zweiten Neustart.

## 2 · PME-Verwaltung
1. **Übersicht** meldet keinen Fehler.
2. **Updates**: Revision 2 für „Weather Station · Dev“ und „Laboratory · Dev“ aktivieren. Ohne diesen Schritt zeichnet weiter Engine 0.10.0; auch das funktioniert, nur ohne Schalter für Grenzen im Labor.

## 3 · Laboratory
| Prüfen | Erwartet |
|---|---|
| „Testkarte starten“, Ort Kaltenkirchen | echte Karte mit Orten und Straßen, dazu erfundenes Wetter, oben „SIMULATION“ |
| Orte Norddeutschland, Elbe, Weser, Hunte | Karte springt hin, Wetterbild zieht mit |
| Zoomen, Verschieben mit Maus und Finger | flüssig, Karte springt nicht |
| Stil hell und dunkel, Ebenen, Deckkraft, Grenzen | sofort sichtbar, Ausschnitt bleibt |
| „Markierung setzen“, auf die Karte tippen | Zeichen am Ort |
| **Vergleich A/B** starten | links interne Karte, rechts PME, gleiche Größe |
| Eine Karte bewegen | die andere folgt; ohne „Gekoppelt bewegen“ nicht |
| „Echte Wetterdaten der Wetterstation“ | auf beiden Seiten dieselbe Radarzeit und dieselben Warnflächen |
| Handy: „Beide“, „A“, „B“ | untereinander oder einzeln groß |

## 4 · Weather Station Premium
1. Regionale Wetterlage öffnen und merken, wie die DWD-Karte aussieht.
2. Zahnrad → Einstellungen → **Kartenengine**: Schalter steht auf Aus, Zustand „Installiert, aber nicht aktiviert“, PME-Version 0.10.2-dev.
3. **An** tippen → „Verfügbar und betriebsbereit“.
4. Regionale Wetterlage öffnen: Unter der Karte steht „Dargestellt mit Premium Map Engine (Engine 0.10.1-dev)“. Radarzeit, Warnflächen, Messstellen, Pegel und Zugrichtung mit vorher vergleichen.
5. PME-Verwaltung in einem zweiten Fenster → Übersicht → **Laufende Karten**: „Weather Station Premium 3.9.0“ mit Ebenen; Einzelheiten unter Diagnose → Browser und Karten.
6. Dasselbe auf iPad und Android. Der Schalter gilt je Gerät.

## 5 · Störung und Rückkehr
1. DWD-Karte mit PME offen lassen. Einstellungen → Geräte & Dienste → Premium Map Engine → **Deaktivieren**.
2. Nach höchstens anderthalb Minuten zeichnet die interne Karte, darunter steht der Grund.
3. Wieder aktivieren → „Erneut verbinden“ tippen oder kurz warten. Die PME zeichnet wieder.
4. Schalter auf **Aus** → sofort interne Karte.

## 6 · Rückmeldung
Hilfreich sind: Gerät und Browser, was anders aussieht als vorher, ob es flüssig läuft, und der Diagnoseexport der PME (ohne Koordinaten und Wetterwerte). „Abgenommen“ gilt erst, wenn du es ausdrücklich schreibst.

## Zurück
| Was | Wie |
|---|---|
| nur die PME-Karte | Schalter Aus |
| Wetterstation | in DRA Zweig `WSP-3.8.xx` (3.8.65) installieren |
| PME | in DRA Zweig `frozen/v0.10.0-dev` installieren; oder in der Verwaltung Profil → „Zurückrollen“ |
