# Plattform 0.10: Verträge und Aufbau

Home Assistant verwaltet und liefert aus, gezeichnet wird im Browser. Die Engine (`src/`) kennt die Plattform nicht und läuft weiter ohne Home Assistant. WeatherRouter beschafft Daten, die Anwendungen bewerten, PME zeichnet.

## Zehn Bereiche
| Bereich | Ort | Aufgabe |
|---|---|---|
| Render Core | `src/`, Modul `render-core` | Karte, Ebenen, Licht, Ansichten |
| Engine-Module | `src/`, eingeteilt in `contracts/modules.json` | Atmospheric, Synoptic, Lightning, Celestial, Terrain, Precipitation, Hydrology, Hazard, Time Machine, Adapter |
| Gemeinsame Ressourcen | Module `maplibre`, `geo-offline` | MapLibre 6.6.0 mit Worker, Offline-Grundkarte |
| Versionspool | `pool.py` | Inhalte, Module, Verbünde |
| Profilverwaltung | `profiles.py` | Revisionen, Aktivierung, Rückfall, Zuordnung |
| Verträglichkeit | `contract.py`, im Browser `platform/client/evaluate.js` | Versionen, Abhängigkeiten, Handshake |
| Consumer Registry | `consumers.py` | Sitzungen, Lebenszeichen |
| Diagnosezentrale | `diagnostics_center.py`, `diagnostics.py` | Befunde, Export |
| Integrationsschicht | `__init__.py`, `runtime.py`, `http.py`, `websocket_api.py`, `config_flow.py`, `repairs.py`, `frontend/` | Lebenszyklus, Auslieferung, Verwaltung |
| Laboratory | `lab/`, `platform/client/local-host.js` | Karten, Prüfstand, Vorschau ohne Home Assistant |

Python-Dateien liegen in `custom_components/premium_map_engine/`. **Quelle der Verträge ist `contracts/`**; `scripts/build_platform.py` kopiert sie in die Integration.

## Modulvertrag (`pme.module.v1`)
- Kennung `<id>@<version>`, Dateiliste mit SHA-256, Größe und Typ, `requires` (Versionsbereiche), `provides` (Funktionen), `digest` über die ganze Liste.
- **Unveränderlich:** Gleiche Version heißt gleicher Inhalt. `contracts/published.json` hält jeden Stand fest; ändert sich eine Datei, bricht der Bau ab, bis die Version in `contracts/modules.json` steigt.
- Module sind eine Einteilung des vorhandenen Codes, keine künstliche Zerlegung. Sie importieren einander weiter direkt.

## Verbund (`pme.suite.v1`)
Ein Verbund ist die kleinste **gemeinsam geprüfte** Zusammenstellung. Weil die Module einander direkt importieren, wird nie frei gemischt: Ein Profil wählt einen Verbund und schaltet darin Funktionen und Module ab. Wer ein einzelnes Modul erneuern will, baut und prüft einen neuen Verbund; unveränderte Module werden dabei nicht doppelt gespeichert.

Die Prüfsumme aller Module ergibt die Adresse `/premium_map_engine/t/<Baum>/<Pfad>`. Jeder Baum hat eigene ES-Module, eigenes MapLibre, eigenen Worker. Karten sitzen in einem Shadow DOM, ihre Stile wirken nicht nach außen. So laufen mehrere Fassungen auf einer Seite.

Mitgeliefert: `0.9.2-dev` (Zweig `frozen/v0.9.2-dev`), `0.10.0-dev` (Zweig `frozen/v0.10.0-dev`) und `0.10.1-dev`.

## Profilvertrag (`pme.profile.v1`)
Felder: Kennung, Familie, Kanal (`stable`, `dev`, `experimental`), Verbund und Baum, Module mit Version und Prüfsumme, Funktionen, Darstellung, Ansichten, Budgets, verträgliche Anwendungsversionen, Datenverträge, Schnittstelle, Revision, Herkunft, Status, Prüfsumme.

| Regel | Umsetzung |
|---|---|
| Revisionen sind unveränderlich | jede Änderung ergibt eine neue Revision mit `parent` |
| Status | DEV oder REVIEW; ACCEPTED nur durch einen Administrator mit getipptem „ABGENOMMEN“. Danach nicht löschbar |
| Neue DEV-Module gelangen nicht in STABLE | ein Update legt nur neue Revisionen an. Aktiv bleibt, was aktiv ist |
| Updatepolitik je Profil | von Hand (Vorgabe), Hinweis, automatisch (nur DEV und EXPERIMENTAL, nie abgenommene) |
| Aktivieren | erst alle Prüfsummen rechnen, dann umschalten; die alte Revision wird Rückfall |
| Transaktion | Kopie ändern, speichern, erst dann übernehmen. Schlägt das Speichern fehl, ändert sich nichts |
| Sicherungen | die letzten 8 Stände vor Änderungen; Wiederherstellung ganz oder je Profil, spätere Revisionen bleiben |

Neun Profile: GR, WSP und LAB, je STABLE (`0.9.2-dev`, REVIEW), DEV und EXPERIMENTAL (`0.10.1-dev`, DEV). „Gelände in 3D“ gilt als experimentell, weil Höhendaten getrennt abzulegen sind und Messwerte von echten Geräten fehlen.

## Consumer-Vertrag (`pme.handshake.v1`)
Vorlage zum Kopieren: [`platform/examples/pme-guard.js`](../platform/examples/pme-guard.js). Client: `import('/premium_map_engine/client.js')`.

| Befehl (WebSocket) | Zweck |
|---|---|
| `premium_map_engine/consumer/handshake` | Anwendung, Version, Instanz, Sitzung, Pflicht- und Wunschfunktionen, Schnittstelle, Datenverträge → Status, Gründe, Profil, freigegebene, fehlende und experimentelle Funktionen, Adressen |
| `…/heartbeat` | alle 30 s; meldet zurück, ob eine neuere Revision aktiv ist |
| `…/report` | Phase, geladenes Profil, Befunde, Messwerte |
| `…/goodbye` | Abmeldung |

- Antwort `ready`, `degraded` (Wunschfunktion fehlt) oder `fallback` (die Anwendung zeichnet selbst). Eine Ablehnung ist eine Antwort, kein Fehler.
- `version` ist die **Produktversion der Karte**, nicht die Nummer im HA-Manifest. GewitterRadar 4.14.46 trägt dort 0.25.232.
- Profilwahl: Zuordnung der Instanz, dann der Anwendung, dann Wunsch der Anwendung, dann Vorgabe.
- Sitzungen leben nur im Speicher. Nach 90 s ohne Lebenszeichen gilt ein sichtbares Fenster als verstummt, ein verborgenes nach 12 Minuten. Fenster erzeugen nie Konfiguration.
- Offene Karten wechseln ihre Revision nicht im Betrieb; der Client meldet `update`, die Anwendung entscheidet.
- Verschwindet die Integration, meldet der Client `connection { ok: false, code }` und später `{ ok: true }`. Karten bleiben stehen; ob die Anwendung wechselt, entscheidet sie (D-63).
- `connectPme()` wirft nie. Nicht freigegebene Ebenen übergeht die Karte und meldet `feature.missing`.

## Diagnosevertrag
Fünf Ebenen: A Integration und System, B Module, C Profile, D Anwendungen, E Browser und Karten. Zustände: bestanden, Hinweis, Fehler, nicht prüfbar, nicht erforderlich, inaktiv. **Nur die ersten drei zählen in „18/18“.**

30 stabile Codes in [`contracts/codes.json`](../contracts/codes.json), Bedeutung wird nie geändert. `engineFault` trennt Fehler der Engine von allem anderen: Fehlende oder alte Wetterdaten sind nie ein Fehler der Engine. Der Fehler einer Anwendung färbt keine andere.

Messwerte kommen nur vom Browser. Temperatur, Akku und GPU-Auslastung verrät kein Browser, dort steht „nicht verfügbar“. Ebenso GPU-Zeit und Grafikspeicher, solange die Anwendung keinen eigenen Wert übergibt (`measure`).

**Export** (`pme.export.v1`, JSON und Text): ohne Koordinaten, Zugangsdaten, Entitäten, Personen und Wetterwerte. Freitext aus Browsern wird auf bekannte Wörter gekürzt, Kennungen werden je Export neu verschlüsselt. Für Export2Git und die DEV Tools liegt ein Umschlag bereit (`pme.repository_export.v1`: Projekt, Version, Dateipfade). Versendet wird nichts; die Anbindung ist nicht gebaut.

## Speicher
| Ort | Inhalt | Im Backup |
|---|---|---|
| `/config/premium_map_engine/pool` | Versionspool, zurzeit 8,7 MB für zwei Verbünde (ohne Mehrfachnutzung 17 MB) | ja |
| `/config/premium_map_engine/import` | weitere Bündel, selbst abgelegt | ja |
| `/config/.storage/premium_map_engine.*` | Zustand, 8 Sicherungen, Verlauf (höchstens 200 Einträge, 30 Tage) | ja |
| `/config/.cache/premium_map_engine/runtime` | gepackte Antworten, jederzeit neu erzeugbar | nein |
| `/config/.cache/premium_map_engine/terrain` | Höhendaten (`dem.json` und Kacheln), selbst abgelegt | nein |

Der Pool liegt außerhalb der Integration, weil HACS und DRA deren Ordner beim Update vollständig ersetzen.

**Referenzen** halten einen Verbund: jede gespeicherte Revision, Rückfall, Abnahme, Referenzschutz, laufende Karten. Bereinigt wird nur, worauf nichts verweist, von Hand mit Vorschau oder auf Wunsch nachts. **Absturzsicher:** erst Inhalte, dann Module, zuletzt der Verbund; ein Abbruch hinterlässt höchstens verwaiste Inhalte. Beschädigtes wird nie ausgeliefert.

## Neue Version bauen
1. Code ändern, Version des betroffenen Moduls in `contracts/modules.json` erhöhen, neuen Verbund in `contracts/suites.json` eintragen; für den bisherigen `commit` und seine Modulversionen festhalten.
2. DEV-Profile auf den neuen Verbund stellen. STABLE erst nach Christians Entscheidung.
3. `python3 scripts/delivery.py version <neu>`, `python3 scripts/build_platform.py --publish`, `python3 scripts/platform_vectors.py`, Prüfungen, Commit. Nach dem Push auf `main` prüft die CI die Installation und schiebt den Zweig der Versionslinie weiter; DRA bietet den Stand dann an.
