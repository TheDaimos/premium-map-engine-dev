# Entscheidungen

| ID | Entscheidung | Status |
|---|---|---|
| D-01 | Keine HA-Integration, kein Dienst | vorgegeben (Masterauftrag) |
| D-02 | ES-Module ohne Pflicht-Build; MapLibre injiziert | gesetzt, änderbar |
| D-03 | MapLibre 6.6.0 wie WSP (neuer ist verfügbar; Wechsel nur gemeinsam) | gesetzt, änderbar |
| D-04 | Eigene Stilerzeugung statt Umfärben fertiger OpenFreeMap-Stile | gesetzt |
| D-05 | Offline-Grundkarte aus Natural Earth | gesetzt |
| D-06 | Lizenz: Gemeinschaftslizenz Modell B (Text aus WSP, Name ersetzt) | von Christian bestätigt am 27.12.2026 |
| D-07 | Kein Quellcode aus privaten Repositories | gesetzt |
| D-08 | Warnstufe = Farbe, Gefahrenart = Muster | gesetzt |
| D-09 | Wasser in Dunkelstilen wie vorgegeben, zusätzlich Küstenlinie zur Lesbarkeit | gesetzt |

## D-10 Geglätteter Niederschlag als eigener Modus (2026-12-24)

„Weich“ behält den unveränderten Rasterkern (fachliche Sperre). Für ein ruhigeres Bild gibt es `smooth`: Interpolation zwischen Zellmitten, gleiche Abdeckung, nasse Bildpunkte bleiben nass, keine höheren Werte. Die Konturen sind Darstellung, keine Messgrenzen; `precise` zeigt das Rohraster. Labor-Standard ist `smooth`, Engine-Standard bleibt `soft`. Status: von Christian noch nicht abgenommen.

## D-11 · Effekte sind Darstellung, nie Daten (24.12.2026)
Wolkenform und -höhe sowie Blitzform und -höhe sind Gestaltung. Ort und Alter eines Blitzes stammen ausschließlich aus den gelieferten Daten; ohne frischen Einschlag im Bildausschnitt blitzt nichts. Lichtimpulse bleiben unter drei je Sekunde und entfallen bei „Bewegung reduzieren“. Die Symbole bleiben die verlässliche Information.

## D-12 · Cluster-Regeln aus GewitterRadar (24.12.2026)
Regeln, Farben und Maße der Cluster folgen dem öffentlichen Repository `TheDaimos/gewitterradar` (Modell B, Christian Köhler). PME setzt sie eigenständig um; die Parität ist per Test gesperrt. Das setzt voraus, dass PME ebenfalls unter Modell B steht (D-06, bestätigt am 27.12.2026).

## D-13 · Warnfüllung unter, Warnkontur über den Wolken (24.12.2026)
Eine Wolke darf keine Warnfarbe annehmen, eine Warnung nie verschwinden. Deshalb liegt nur die Kontur über der Atmosphäre.

## D-14 · Ein Blitz leuchtet live höchstens einmal (24.12.2026)
Wiederholtes Aufleuchten sähe wie neue Einschläge aus. Wiederholung gibt es nur im gekennzeichneten Labor (`effectLoop`). Historische Blitze leuchten nur im Wiedergabemodus.

## D-15 · Wiedergabe mit inhaltsbasierten Cluster-IDs (24.12.2026)
Live gilt die gedämpfte Identität des Originals. In der Wiedergabe folgt die ID aus dem ältesten Blitz, damit jeder Zeitpunkt unabhängig vom Weg dorthin gleich aussieht.

## D-16 · Qualität nach Messung (24.12.2026)
„Automatisch“ regelt nach gemessener Renderzeit. Nur Wolken werden reduziert, nie Fachinformationen.

## D-17 · ADR: Fachlogik bleibt in der Anwendung, PME zeichnet (25.12.2026)
**Lage:** Mit Synoptik, Zeitreise und Gefahrenlage wächst die Versuchung, in PME zu bewerten.
**Entscheidung:** Die Anwendung liefert Daten samt Quelle, Zeit, Lauf, Abdeckung und Bewertung (Gefahr, Radien, Wolkenprofil). PME prüft die Form, lehnt Unzulässiges mit Grund ab und zeichnet. Einzige Ableitung: Druckzentren aus einem gelieferten Feld, immer als „abgeleitet“ gekennzeichnet und abschaltbar.
**Folge:** Classic hängt von keiner neuen Datenquelle ab. Fehlende Daten sperren eine Ansicht sichtbar (`getCapabilities`), statt sie zu füllen.

## D-18 · Vorgerechnete Wolkenkörper statt Rauschfeld (25.12.2026)
Verglichen wurden Rauschfeld (0.6), sortierte 2D-Scheiben, glattes Volumen und Volumen mit Feinstruktur (`docs/bilder/0.7.0-dev/vergleich/20-technikvarianten.jpg`). Das Volumen hat als einziges eine lesbare Silhouette aus jeder Richtung und kostet je Bildpunkt weniger als das Rauschfeld, weil das Sonnenlicht nur einmal gerechnet wird. Die Scheiben bleiben für die Ersatzkarte.

## D-19 · Paketgrenze 400 kB (25.12.2026)
*Überholt durch D-36.*

Die selbst gesetzte Grenze für eigenen Code stieg von 300 auf 400 kB (Ist: rund 340 kB unkomprimiert). Synoptik, Zeitmodell, Bedienleisten und Ersatzkarte sind dazugekommen.

## D-20 · Grenzen unter den Wolken (25.12.2026)
Ersetzt die Reihenfolge aus 0.6. Grenzen gehören auf den Boden; über der Wolke gezeichnet wirkten sie aufgemalt. Warnkonturen, Cluster und amtliche Linien bleiben darüber.

## D-21 · Angehobene Cluster nur in 3D-Ansichten (25.12.2026)
`pins` hebt die Bubble ab 25° Neigung an; Ort, Kennung, Zahl, Farbe und Regeln bleiben unverändert. Classic setzt `pins: false`.

## D-22 · Prognosen nur mit Modelllauf (25.12.2026)
Ohne `runTime` wird eine Prognose abgelehnt. Vergangene Zeitpunkte zeigen nur Messung oder Analyse; alte Prognosen nur auf ausdrücklichen Wunsch.

## D-23 · Bewegung aus festen Loben und Feinrauschen (25.12.2026)
Verglichen wurden Verformung allein im Shader, Überblendung vorgerechneter Körper und die Mischform aus wenigen festen „Loben“ (Prozessor) mit wandernder Feinstruktur (Grafik); Bild: `docs/bilder/0.8.0-dev/vergleich/20-bewegungsverfahren.jpg`, Zahlen: `tests/bench/bewegung.json`. Die Mischform hat bei gleichen Kosten die kleinsten Sprünge von Bild zu Bild, lässt sich je Wolkenart dämpfen und braucht keine Nachrechnung im Betrieb. Das reine Shaderverfahren schiebt auch Basis und Rand, die Überblendung rechnet je Wolke alle 15 s einen neuen Körper.

## D-24 · Blitztyp nur aus der Quelle (25.12.2026)
Bis 0.7 zeigte jeder Blitz einen gestalteten Bodenkanal. Das legt einen Typ nahe, den die Daten nicht enthalten. Jetzt entscheidet allein `strikeType`; ohne Typ leuchtet höchstens die gelieferte Wolke, ohne Wolke nichts.

## D-25 · Gelände nur mit gelieferter Höhenquelle (25.12.2026)
PME verlangt Kacheln, Kodierung und Quellenangabe von der Anwendung. Das Labor nutzt NASA SRTM30 (30 Bogensekunden, frei weitergebbar). Feinere freie Kacheln (CGIAR, Viewfinder Panoramas, JAXA) scheiden wegen Einschränkungen oder ungeklärter Weitergabe aus. Überhöhung ist nie Vorgabe und wird gekennzeichnet.

## D-26 · Wasser aus der gezeichneten Grundkarte (25.12.2026)
Der Glanz erkennt Wasser an der unmittelbar davor gezeichneten Wasserfarbe. So stimmt die Uferlinie bei jeder Grundkarte auf den Bildpunkt, ohne eigene Wasserflächen.

## D-27 · Paketgrenze bleibt 400 kB (25.12.2026)
*Überholt durch D-36.*

Der eigene Code liegt bei rund 396 kB unkomprimiert mit Kommentaren. Die Grenze wurde nicht angehoben; für 0.9 ist kaum Spielraum.

## D-28 · Shader und Wolkenkörper gehören dem Grafikkontext (27.12.2026)
Bis 0.8 baute jeder Stilwechsel alles neu. Jetzt bleiben Programme bis zum Ende des Kontexts, Texturen acht Sekunden über den letzten Nutzer hinaus. Ergebnis: 0 statt 192 Übersetzungen bei zwölf Stilwechseln.

## D-29 · Kantenglättung nach Pixeldichte (27.12.2026)
MSAA vervierfacht den Bildspeicher. Ab doppelter Pixeldichte sind die Stufen kleiner als ein CSS-Pixel; dort ist sie aus. `antialias: true` erzwingt sie.

## D-30 · Adapter folgen den echten Antworten (27.12.2026)
Die in 0.6 erfundene neutrale Router-Form hätte jede Anwendung zu einer eigenen Übersetzung gezwungen. Der WeatherRouter 1.0.7 ist veröffentlicht; die Adapter nehmen jetzt seine Antworten. Direkte Anbieterformate (PEGELONLINE) sind entfallen.

## D-31 · Radar bleibt in Anbieterfarben (27.12.2026)
Der Router liefert gefärbte Kacheln und eine Legende, keine Zahlenwerte. PME ordnet Farben der Legende zu, rechnet aber nie auf genauere Werte zurück und bietet „Interpoliert“ dafür nicht an.

## D-32 · Fehlt eine Ebene in der nächsten Übergabe, verschwindet sie (27.12.2026)
`applyAdapted` ließ bis 0.8 das letzte Radarbild stehen, wenn der Router ausfiel. Ein altes Bild ohne Quelle sieht aktuell aus. Jetzt wird die Ebene entfernt und der Grund genannt.

## D-33 · Budget durch Aufräumen gehalten (27.12.2026)
*Überholt durch D-36.*

Grenze weiter 400 kB. Platz für Radarkacheln, Adapter, Ganglinie und Datenstand kam aus gemeinsamem Rahmen für eigene Zeichenebenen, entfallenen Doppelungen und Adaptern sowie gestrafften Kommentaren. Für 0.10 gilt: erst Umfang oder Budget gemeinsam festlegen.

## D-34 · Feinere Höhen: DGM200 zuerst (27.12.2026)
Empfehlung mit Begründung in `docs/HOEHENQUELLEN.md`. Werkzeug und Vertrag sind fertig, Daten sind nicht eingebunden.

## D-35 · Geländenetz folgt der Auflösung der Höhen (27.12.2026)
MapLibre teilt jede Geländekachel 128-mal. Für Höhen mit 900 m Raster reichen 64 Teilungen ohne sichtbaren Unterschied. Ab Kachelstufe 8 gilt wieder das volle Netz.

## D-36 · Keine Größengrenze für eigenen Code (27.12.2026)
Entscheidung von Christian. Die 300 und später 400 kB hatte Claude selbst gesetzt; sie waren nie eine Vorgabe von Christian. Der Paketbau nennt die Größe und weist auf Sprünge über 25 % hin, bricht aber nicht ab. Lesbarer Code mit Kommentaren und gewünschte Funktionen gehen vor. Doppelter und toter Code wird weiter entfernt.

## D-37 · Symbole der Anwendungen bleiben in den Anwendungen (27.12.2026)
Entscheidung von Christian. Seine originalen Premiumgrafiken kommen nicht in das öffentliche PME-Repository. PME nutzt eigene Grafiken; GewitterRadar und Weather Station bringen ihre Symbole selbst mit.

## D-38 · DGM200 als Höhenquelle gewählt (27.12.2026)
Christian hat dem Vorschlag aus D-34 zugestimmt. Christian hat die Datei bereitgestellt (Produktstand 2026); sie ist im Labor eingebunden. Außerhalb Deutschlands bleibt NASA SRTM30, ohne Angleichung an der Grenze, weil jede Angleichung Höhen erfinden würde.

## D-39 · Cluster als Vorgabe, Einzelblitze umschaltbar (27.12.2026)
Entscheidung von Christian: gleiches Verfahren wie in GewitterRadar. Vorgabe sind Cluster, die sich ab der Zoomstufe des gewählten Profils in Einzelblitze auflösen; Treffer im Gefahrenradius bleiben immer einzeln. Umschalten auf „Einzelblitze“ ist die Wahl des Nutzers und gilt über Ansichtswechsel, Stilwechsel und neue Daten hinweg, auch mit Wolken und Blitzlicht. Bisher setzte jeder Ansichtswechsel sie zurück, und die nächste Datenlieferung über den Adapter schaltete das Blitzlicht der Ansicht ab.

## D-40 · Leichtes Geländenetz auch für 200-m-Höhen (27.12.2026)
Ändert D-35: 64 Teilungen gelten jetzt bis einschließlich Kachelstufe 8. Volles Netz kostet mit dem DGM200 im Vergleich 745 statt 463 ms (Alpenrand) und 921 statt 535 ms (Harz) je Bild (Software-Grafik); im Bild ist der Unterschied kaum zu sehen, weil die Schummerung die Einzelheiten trägt. Ab Stufe 9 gilt das volle Netz.

## D-41 · Bewegte Wolken übernehmen das vorige Bild (27.12.2026)
Bis 0.9.0 begann bei jedem Kameraschritt die Bildverfeinerung neu. Zu sehen war ein einzelnes Rohbild in geringerer Auflösung; sein festes Streumuster wirkte wie Körnung oder ein Webmuster. Jetzt wird das vorige Bild über die Tiefe in die neue Ansicht übernommen und mit dem neuen verrechnet. Geprüft und verworfen: längere Verfeinerung je Bild (zu teuer), stärkeres Weichzeichnen (Wolken verlieren Zeichnung). Das ruhende Bild ist Bildpunkt für Bildpunkt von der Vorgeschichte unabhängig.

## D-42 · Zwei Blitzmechanismen, ein Licht (27.12.2026)
Auftrag 0.9.1 erlaubt atmosphärische Blitze ohne einzelnes Ereignis, wenn die Anwendung Gewitteraktivität liefert. Damit ändert sich die bisherige Regel „kein Lichteffekt ohne geliefertes Ereignis“; `AGENTS.md` ist angepasst. Atmosphärische Impulse entstehen erst beim Zeichnen und sind kein Datensatz. Deshalb können sie weder gezählt noch bewertet werden. Es leuchtet immer nur eine Quelle; Ereignisse haben Vorrang. Höchstens zwei Impulse je Sekunde (unter der üblichen Schwelle von drei).

## D-43 · Erdblitz bei unbekanntem Typ ist abschaltbare Illustration (27.12.2026)
Ergänzt D-24. Die Blitzortung nennt keinen Typ. `groundUnknown` zeichnet auf Wunsch der Anwendung trotzdem einen Kanal bis zum gelieferten Ort. Der Typ bleibt „nicht geliefert“. Vorgabe war zunächst **aus**; geändert durch D-45. Nennt die Quelle „Wolke“, entsteht nie ein Erdblitz.

## D-44 · Gleiche Lichtproben in Bewegung (27.12.2026)
In Stufe „Hoch“ rechnete das Bewegtbild mit weniger Lichtproben und änderte dabei die Helligkeit der Wolke. Die Proben bleiben jetzt gleich; das kostet dort rund 10 % je Bild.

## D-45 · Erdblitze bis zum gemeldeten Ort sind Vorgabe (27.12.2026)
Entscheidung von Christian, ändert D-43. `groundUnknown` ist jetzt **an** und bleibt abschaltbar. Unverändert: Der Typ heißt weiter „nicht geliefert“, die Diagnose führt den Kanal als Illustration, ein gelieferter Typ geht vor, und bei „Wolke“ als Quellenangabe entsteht nie ein Erdblitz. Der Kanal reicht nun auch am Rand bis in die Wolke: Verschoben wird nur sein gestaltetes oberes Ende, nie der Fußpunkt.

## D-46 · Ruhige Feinzeichnung auch bei stehender Karte (27.12.2026)
Das restliche Flimmern entstand nicht durch die Kamera, sondern durch die langsame Eigenbewegung der Wolke: Jedes Bild mischte 24 % eines Rohbilds ein. Jetzt berechnet der Wolkendurchgang zusätzlich, wohin sich jeder Bildpunkt seit dem vorigen Bild bewegt hat; das vorige Bild folgt der Wolke und nur noch 12 % kommen neu hinzu. Verworfen: allein weniger übernehmen, denn das zieht nach. Ohne Eigenbewegung und nach einem Kamerahalt bleibt das Bild Bildpunkt für Bildpunkt wie zuvor.

## D-47 · Sonne und Mond am Himmel (27.12.2026)
Wunsch von Christian. Mit gelieferter Zeit stehen beide in der echten Himmelsrichtung, der Mond mit berechneter Phase; unter dem Horizont fehlen sie. Gestaltung sind die gestauchte Höhe (höchstens 10 Grad im Bild, sonst stünden sie über dem Bildrand) und die vergrößerten Scheiben. Ein fester Lichtstil ohne Zeit zeigt einen gestalteten Stand (`source: 'style'`). Bei „Gewitter“ und „Bedeckt“ bleibt der Himmel zu. Die größte Neigung steigt dafür von 78 auf 85 Grad.

## D-48 · Echte Sterne mit Sternbildern (27.12.2026)
Wunsch von Christian. 5.044 Sterne bis zur 6. Größe und 89 Linienzüge aus d3-celestial (BSD-3-Clause), ausgerichtet nach Zeit und Ort der Anwendung. Gestaltung: Höhen gestaucht wie in D-47, Sternbilder auf 30 % verkleinert, damit ihre Form erhalten bleibt und sie ins Bild passen; ein fester Nachtstil zeigt im Labor den Himmel um 21 Uhr UTC. Funkeln, Dunst und die Abschwächung am Horizont sind Darstellung, keine Messung der Luft. Dämmerung und Mondlicht lassen schwache Sterne verschwinden. Verworfen: jeden Stern einzeln stauchen, denn das verzerrt die Sternbilder bis zur Unkenntlichkeit. Funkeln zeichnet nur nach, wenn Himmel im Bild ist, höchstens neunmal je Sekunde, und ruht bei „Bewegung reduzieren“.

## D-49 · Sternschnuppen, Milchstraße, Planeten (27.12.2026)
Wunsch von Christian. Echt sind Tage und Ausstrahlungspunkte von acht Meteorströmen, der Ort der Milchstraße und die Stellung von Merkur bis Saturn. Zeitpunkt und Bahn jeder Sternschnuppe sind erfunden und zählen nirgends mit; sie kommen im Bild viel häufiger als in der Natur (ohne Strom etwa eine je Minute, am Höhepunkt etwa alle sechs Sekunden). Nach Christians Hinweis gibt es vier Ausprägungen (schwach und schnell 50 %, normal 31 %, hell mit nachleuchtender Spur 15 %, Feuerkugel 4 %) mit langem Schweif; Dauer und Farbe folgen der Geschwindigkeit, bei Strömen ist sie echt. Planeten funkeln nicht. Die Milchstraße bleibt absichtlich zart: Ein kräftigerer Entwurf sah wie Bewölkung aus und wurde verworfen.

## D-50 · Christians Mondbilder und echte Mondfinsternisse (27.12.2026)
Wunsch von Christian. `moonImages: { silver, blood }` nimmt Bilder der Anwendung an; die Bibliothek enthält keine (D-37 bleibt für sie gültig), ohne Bilder zeichnet sie den Mond selbst. Das Labor nutzt zwei Zuschnitte seiner Hi-Res-Master aus seinen öffentlichen Repositories GewitterRadar und Weather Station (`scripts/mond.py`, 1024 × 1024). Phase, Schattengrenze und Neigung rechnet die Bibliothek, deshalb genügt je ein vollständig beleuchtetes Bild. Der Blutmond erscheint bei echten Mondfinsternissen (gegen vier bekannte auf 0,03 Größe und 4 Minuten genau geprüft); `setScene({ moon: 'blood' })` zeigt ihn jederzeit als Gestaltung.

## D-51 · Dämmerung ohne Lichtsprung (27.12.2026)
Zwischen 3 und 9 Grad unter dem Horizont mischte „Automatisch“ Abendlicht und Nachtlicht samt ihrer Richtungen. Stehen Sonne und Mond gegenüber, ergab das eine helle Lampe von oben, und die Wolke leuchtete auf. Jetzt verlischt das Sonnenlicht bis 5 Grad unter dem Horizont, danach kommt das Mondlicht aus seiner Richtung. Das Abendrot bleibt beim echten Sonnenort.

## D-52 · Celestial Engine, eigene Version 0.9.2 (27.12.2026)
Sonne, Mond, Sterne und Sternschnuppen kamen erst nach dem Auftrag 0.9.1 hinzu. Christian hat dafür **0.9.2** festgelegt; die Empfehlung der Zweitbewertung, alles unter 0.9.1 zu führen, ist damit überholt. 0.9.1 endet mit Commit `c479c83` (D-45, D-46). Der Himmel wird innerhalb der PME als eigenständige Celestial Engine geführt: Berechnung (`ephemeris.js`, `planets.js`, `star-field.js`), Auswahl je Ansicht (`index.js`) und Zeichnung (`renderer.js`) sind getrennt. Sie kennt nur Zeit, Ort, Lichtstil, Ansicht und Schalter. Die Szene liest weiter ein gemeinsames Licht aus `core/lighting.js`. Beim Umbau blieb das Bild gleich: sechs Himmelsansichten, größte Abweichung 3 von 255.

## D-53 · Gefahrenlage ohne Himmel (27.12.2026)
Vorschlag von Claude, von der Zweitbewertung bestätigt und von Christian beauftragt. `celestial: 'auto'` lässt den Himmel in „Gefahrenlage“ leer, damit nichts von Warnungen ablenkt; `'on'` zeigt ihn überall, `'off'` nirgends. Entfernt ist nichts: Beim Wechsel in eine andere Ansicht ist alles wieder da. Himmelsverlauf, Dunst und Licht auf Wolken und Gelände bleiben in jeder Ansicht gleich.

## D-54 · Zentrale Integration, Engine bleibt eigenständig (27.12.2026)
Auftrag 0.10 hebt die frühere Regel „keine HA-Integration“ (AGENTS.md) auf. Die Engine bleibt davon unberührt: Sie importiert nichts aus der Plattform, Labor und öffentliche Seiten laufen ohne Home Assistant.

## D-55 · Verbünde statt freier Mischung (27.12.2026)
Die Module der Engine importieren einander direkt. Einzelne Module beliebiger Versionen zusammenzusetzen, wäre ungeprüft. Auslieferungseinheit ist deshalb der gemeinsam geprüfte Verbund; Module sind darin einzeln versioniert, prüfbar und nur einmal gespeichert. Ein Profil wählt einen Verbund und schaltet Funktionen ab. Eine künstliche Zerlegung des Codes unterbleibt.

## D-56 · Versionspool außerhalb der Integration (27.12.2026)
HACS und DRA ersetzen den Ordner der Integration vollständig. Der Pool liegt daher in `/config/premium_map_engine`. Caches und Höhendaten liegen in `/config/.cache`, damit Backups nicht wachsen.

## D-57 · Eigenes MapLibre je Fassung (27.12.2026)
Jeder Baum lädt seine eigene Kopie samt Worker, auch wenn die Version gleich ist. Sonst könnten sich Protokolle und Worker-Adressen zweier Fassungen stören. Kosten: einmal rund 1,2 MB je Fassung.

## D-58 · STABLE zeigt auf 0.9.2 mit allen gewohnten Funktionen (27.12.2026)
Die STABLE-Profile bilden 0.9.2-dev samt Himmel, Sternschnuppen und atmosphärischen Blitzen ab, weil Christian diesen Stand gut fand. Status bleibt REVIEW. „Gelände in 3D“ ist EXPERIMENTAL, weil Höhendaten getrennt abzulegen sind und Messwerte echter Geräte fehlen.

## D-59 · GewitterRadar 4.14 DEV als Grundlage (27.12.2026)
Christians Hinweis: Der aktuelle Stand ist V4.14.46 auf `feature/v4.14-monitored-areas`, in Entwicklung, kein Final. `main` (4.13.7) war die falsche Grundlage. Maßgeblich ist die Produktversion der Karte, nicht die Manifestnummer 0.25.232. STABLE nimmt 4.13 bis vor 5.0 an, DEV auch 5.0-Entwicklungsstände. Der Pilot beginnt mit GR-DEV.

## D-60 · Auslieferung über den Deploy Relay Agent (28.12.2026)
Christian möchte die PME mit denselben Werkzeugen weiterentwickeln wie seine anderen Projekte. DRA V2 ist deshalb der reguläre Weg auf die DEV-Instanz, nach Christians Regel mit einem Zweig je Versionslinie (`PME-0.10.xx`). Die CI schiebt ihn erst nach bestandener Installationsprüfung weiter, nie rückwärts. Die Kennung heißt `premium_map_engine_dev`, weil DRA V2 sie aus dem Repository-Namen ableitet; `premium_map_engine` wurde abgelehnt. Ändert sich die Integration, muss ihre Version steigen, sonst liefert die CI nicht aus. Installationsberichte exportiert DRA wie bei den anderen Projekten; an DRA wurde nichts verändert.

## D-61 · Die Kartenschnittstelle gehört der Anwendung (28.12.2026)
Weather Station Premium bekommt eine eigene Datei `map-engine.js`, hinter der interne Karte und PME austauschbar sind. Die PME schreibt der Anwendung nichts vor. Der Vergleich im Laboratory benutzt genau diese Datei: So zeigt er, was in der Wetterstation wirklich gezeichnet wird, und es entsteht kein zweiter Adapter, der abweichen könnte.

## D-62 · Pilot ist die DWD-Karte, der Schalter gilt je Browser (28.12.2026)
Die DWD-Karte bündelt die meisten Inhalte und ist deshalb der aussagekräftigste Vergleich. Der Schalter gilt je Browser wie der Kartenstil, weil die Leistung am Gerät hängt. Das Warnungscenter bleibt vorerst intern.

## D-63 · Laufende Karten bleiben stehen, bis die Integration sicher fehlt (28.12.2026)
Ein Neustart von Home Assistant ist kein Ausfall der PME. Erst wenn die Verbindung steht und die PME 45 Sekunden nicht antwortet, wechselt die Wetterstation zur internen Karte. Danach höchstens drei selbsttätige Versuche mit wachsendem Abstand; bei unverträglichen Fassungen keiner.

## D-64 · Warnungen ohne amtliche Stufe (28.12.2026)
Die interne Karte der Wetterstation zeichnet sie grau. Damit im Vergleich keine amtliche Meldung fehlt, kann das die PME jetzt auch, aber nur mit der Option `unrated` und mit dem Text „ohne Stufenangabe“. Eine Stufe wird weiter nie geschätzt, falsche Stufen bleiben abgelehnt.

## D-65 · Diagnose der Module sitzt im Client, nicht in der Engine (28.12.2026)
Die Anbieter lesen vorhandene öffentliche Werte der Engine. Dadurch ändert sich kein Modul, und die Diagnose gilt auch für die geschützten Stände 0.9.2 und 0.10.0. Neue Module melden sich über dasselbe Verzeichnis an. Der Server kennt nur die Form einer Meldung; Export2Git muss für neue Module nie geändert werden.

## D-66 · Ein festes Ziel für Export2Git (28.12.2026)
Repository und Ordner stehen im Code, nicht in einer Einstellung. So kann keine Fehlbedienung echte Diagnosen in ein öffentliches Repository leiten. Vorbilder: DRA V2 (Warteschlange, unveränderte Wiederholung) und WeatherRouter (Metadaten). Neu: Nach einem Abbruch wird anhand der Git-Prüfsumme erkannt, ob die Datei schon angekommen ist.

## D-67 · Schlüssel nur über den Dialog von Home Assistant (28.12.2026)
Eingabe unter „Konfigurieren“, Ablage im Konfigurationseintrag. Die Verwaltung der PME fragt nie danach und zeigt auch keine Endziffern.

**Geändert am 28.12.2026 (0.11.2):** Christian fand den Dialog nicht, und das Zahnrad führte nicht dorthin. Der Schlüssel lässt sich jetzt auch in der Verwaltung eintragen. Er geht einmal vom Eingabefeld zum Server, wie im Dialog, und nie zurück.

## D-68 · Erst messen, dann beheben (28.12.2026)
Für 3-Finger-Joe gibt es noch keine Ersatzsteuerung. Der künstliche Versuch zeigt: Genau ein Phantomkontakt erzeugt das gemeldete Fehlerbild in MapLibre, zwei erzeugen ein anderes. Die Lösung aus GewitterRadar (Leaflet, zwei Phantomkontakte) lässt sich deshalb nicht einfach übernehmen. Der Knopf „Gesten der Karte neu starten“ ist ein ausdrücklicher Versuch der Person und Teil der Messung, keine Automatik.

## D-69 · Neue Versionslinie 0.11 (28.12.2026)
0.10.2 wartet auf Christians Sichtprüfung (PME-01). Damit dieser Stand unverändert bleibt, wird 0.11 über den eigenen Zweig `PME-0.11.xx` ausgeliefert.

## D-70 · Phantomfinger werden herausgefiltert, die Gesten bleiben bei MapLibre (28.12.2026)
Die Messung zeigt: Neue Finger kommen vollständig an, nur die Liste der aufliegenden ist falsch. Eine eigene Ersatzsteuerung wie in GewitterRadar ist deshalb unnötig. Der Schutz berichtigt am Ereignis die Fingerliste, bevor MapLibre sie liest. Er sitzt im Client statt in der Engine, damit auch die geschützten Stände 0.9.2 und 0.10 ihn bekommen, ohne sich zu ändern. Beweis ist das Verhalten des einzelnen Fingers, nicht die Anzahl und nicht ein Gerätename. Geändert mit 0.11.4: Das Ende des Zeigers allein genügt nicht, weil die App es verschweigt; ein Abbruch gilt für alle Finger.

## D-71 · Höhendaten kommen auf Knopfdruck, nicht im Paket (29.12.2026)
37 MB in jedem DRA-Update wären unnötig, die Daten ändern sich nicht. Die Integration lädt sie einmal aus einem festen Stand des eigenen öffentlichen Repositorys. Das ist kein Abruf bei einem Wetter- oder Kartenanbieter. Selbst abgelegte Daten haben Vorrang. Schattierung und 3D sind getrennt, weil 3D deutlich mehr Rechenleistung braucht; Höhen werden nicht überhöht. Ändert D-38 nur für den Betrieb, nicht für das Labor.

## D-72 · Ein Kachelvorrat für alle Radarebenen; gerechnet wird nur Sichtbares (30.12.2026)
Radarkacheln sind durch Adresse und Radarzeit eindeutig. Deshalb teilen alle Radarebenen einer Seite einen Vorrat, und ein Download gehört dem Vorrat, nicht der Ebene. So verliert eine Anwendung nichts, wenn sie je Antwort eine neue Ebene anlegt. Ein Abbruch ist keine Aussage über Daten und wird nie schraffiert. Christian (30.12.2026): Unsichtbare Bereiche dürfen nicht dauernd mitgerechnet werden; das gilt für Wolken, Gewitterwolken, Wind und alles Weitere, zentral in der Engine. Vorbereitet wird wie in GewitterRadar der Ausschnitt plus 30 % Rand, animiert nur Sichtbares. Bei geneigter Karte gilt der „Nebel des Krieges“ (NDK): Christian wählte am 30.12.2026 Variante D, die Karte bleibt klar, Radar, Wolken und Wind enden bei der 2,4-fachen Entfernung zur Kartenmitte („es macht keinen Sinn, das Niederschlagsradar zu begrenzen, aber den Wind weiter zu zeigen“). Blitze, Warnflächen, Ortsnamen und die Karte bleiben immer.

