# Gemeinsame Aufgaben- und Fehlerliste

Neue Meldungen werden mit eigener Nummer ergaenzt. Ein Haken bedeutet umgesetzt und lokal geprueft; Geraetetests sind gesondert aufgefuehrt.

- [x] **01 — Grundgestaltung:** dunkles Jellyfin-Theme mit Einfluessen aus Apple TV, Kodi und Moonfin.
- [x] **02 — Navigation:** eigene, flache Kontur mit gerundeten Ecken und schmaler aktiver Markierung.
- [x] **03 — Ungewuenschte Dekoration:** Werbetag ueber dem Titel und alte Wortmarke entfernt.
- [x] **04 — Karten:** rechteckige aeussere Rahmen und Hintergrund-Ecken entfernt; Bildebenen werden gemeinsam abgeschnitten.
- [x] **05 — Profilmenue:** einheitliche Icon-Flaechen und getrennte, ausgerichtete Textspalten.
- [x] **06 — Player:** kompakte, mittig begrenzte Leiste, kleinere Icons am Desktop, groessere Fokusziele im TV-Modus.
- [x] **07 — Detailansichten:** Film-, Serien- und Episodendetails mit kleinerem Poster und klarer Titel-/Medienhierarchie.
- [x] **08 — JS auslagern:** bisherigen Stand inklusive Hero-CSS und Tests als separates Archiv gesichert; kein neues Repo angelegt.
- [x] **09 — Nur CSS:** eigener Client-JavaScript-Code und Hero-Abhaengigkeiten aus dem Theme entfernt; aktive Navigation und Wiedergabe-Beschriftung verwenden native HTML-Zustaende.
- [x] **10 — Hover-Kontrast:** helle Texte und Icons auf dunklen Menue-/Listenflaechen, auch bei Auswahl und Fokus.
- [x] **11 — Detailhintergrund/Logo:** Filmlogo darf den Titel nicht ueberlagern; Originaltitel kleiner darstellen; Hintergrund unter laengeren Beschreibungen vollstaendig abdunkeln. Mit echtem Logo-Bild, Originaltitel und ausgeklappter langer Beschreibung lokal geprueft.
- [x] **12 — SyncPlay (drei Personen):** Icon im Badge zentriert; Dropdown-Abstaende und Hover-Kontrast wie im Profilmenue geprueft.
- [x] **13 — Lautstaerkeanzeige:** uebergrosse Zahl und Schieberegler-Daumen verkleinern; Tooltip oberhalb der Player-Leiste halten. 12-Pixel-Zahl in 26-Pixel-Tooltip; 0, mittlerer Wert und 100 auf Desktop und TV ohne Ueberlappung geprueft.

- [x] **14 — Karten-Hover:** zarten weissen Rahmen auf allen Bild-/Overlay-Ebenen entfernen; Tastatur- und TV-Fokus getrennt erhalten.
- [x] **15 — Detail-Kontextmenue:** grosse runde Icon-Flaechen entfernen; feste Iconspalte, gleichmaessige Zeilen und Textabstaende fuer das Legacy-Action-Sheet.
- [x] **16 — Detailseite erneut gestalten:** zusammenhaengendes Raster, kompakterer Titel-/Aktionsbereich, ruhigere Spurauswahl, lesbarer Beschreibungstext und sauber begrenzter Hintergrund.
- [ ] **17 — Schwebender Fenster-Button:** stammt vom Firefox-/Zen-Browser (Bild-in-Bild). Kein Theme-Element und mit Website-CSS nicht entfernbar. Browseroption fuer Bild-in-Bild-Videosteuerung deaktivieren; Jellyfins eigener PiP-Button bleibt erhalten.
- [x] **18 — Klick auf Karten-Menue:** weissen Fokusrahmen beim Oeffnen der drei Punkte entfernt. Animationsframes waehrend des Klicks erfasst: 56 in Chrome und 47 in Firefox; in keinem Frame ein sichtbarer Kartenrahmen.
- [x] **19 — Meine Medien:** Titel bleiben beim Hover unveraendert hell; Overlay auf Bibliotheks-Kacheln transparent, damit auch eingebrannte Titel nicht dunkler werden. In Chrome und Firefox geprueft.
- [x] **20 — Episoden-Detailseite:** Landschaftsbild und Titel als gemeinsamer Kopfbereich; Inhalt darunter ueber die ganze Breite statt leerer linker Spalte. Spurauswahl als echte, einheitliche Felder; dezente Nebenaktionen und klarere Metadaten.
- [x] **21 — Sprache:** zusaetzliche Originaltitel-Zeile im Theme ausblenden und fremdsprachige Originaltitel aus den lokalen Testdaten entfernen. CSS kann unmarkierte Metadatentexte nicht nach Sprache filtern oder uebersetzen; Namen/Haupttitel benoetigen bei Bedarf eine Korrektur der Jellyfin-Metadaten.
- [x] **22 — Zeitsprung-Anzeige:** kompakter dunkler Tooltip mit 13-Pixel-Ziffern oberhalb der Player-Leiste. Native Zeitvorschau in Chrome Desktop/TV/Mobil und Firefox Desktop an beiden Raendern und mittig geprueft. Kapitel-Markup mit/ohne Bild separat als DOM-Testaufbau geprueft; native Trickplay-Spriteabmessungen bleiben unveraendert. Serverseitige Trickplay-Erzeugung nicht getestet.

- [x] **23 — Spurauswahl:** komplette Audio-/Untertitel-/Versionsfelder klickbar; Beschriftung/Rand/Pfeil treffen das native Select. Abgerundetes dunkles Menue mit Auswahlhaken in unterstuetzenden Maus-Browsern; TV nutzt Jellyfins gestaltetes Vollbildmenue. Firefox/Zen behalten das nur begrenzt per CSS gestaltbare Browser-Popup. Klick und Spurwechsel in Chrome/Firefox jeweils Desktop, TV und Mobil geprueft. Ohne Alternativen deaktivierte Videoauswahl bleibt eine Information.

- [x] **24 — Doppelter Detailhintergrund:** drei ueberlagerte Verlaeufe durch einen Seitenverlauf ersetzt; Hintergrund-Platzhalter und Wrapper transparent. Seitenhintergrund waechst bis zum Ende des Inhalts. Film/Serie/Episode in Chrome/Firefox jeweils Desktop, TV und Mobil sowie ausgeklappte Beschreibung geprueft. Einfarbiger Hintergrundtest zeigt kein erneutes Aufhellen an der ehemaligen Kante.

- [x] **25 — Home-Button links:** nativen Home-Link separat links platziert; Bibliotheken mittig, Aktionen rechts. Unter 1100 Pixeln Bibliotheken in eigener Zeile. Sechs Navigationseintraege als DOM-Testaufbau, Klick/Tab-Fokus und fehlende Ueberlappung in Chrome/Firefox bei 2424/1600/1200/1024 Pixeln geprueft. Jellyfins kompakte Navigation bleibt erhalten.
- [x] **26 — Breitere Player-Leiste:** maximale Breite 1360 Pixel am Desktop und 1520 Pixel im TV-Layout; mobil 370 Pixel bei 390 Pixel Viewport. Mittige Position, Randabstand und kompakte Hoehe in Chrome/Firefox geprueft.

- [x] **27 — Einheitlicher Home-Button:** Home und Navigation nutzen dieselbe Aussenhoehe (54 CSS-Pixel), 16-Pixel-Rundung, Rahmenfarbe, Hintergrund und Schatten. Gemeinsame 5-Pixel-Aussenabstaende plus identische innere Buttonabstaende; aktive Markierung nach innen versetzt. Chrome/Firefox bei 2424/1600/1200/1024 Pixeln mit sechs Navigationseintraegen geprueft.

- [x] **28 — Rahmenloser Home-Schriftzug:** Kasten, Rahmen, Schatten, Unterstrich und Klickwelle entfernt; lokale Display-Schrift (20 Pixel, Gewicht 500), 24-Pixel-Logo und heller Hover. Link, gleiche vertikale Ausrichtung und Tastaturfokus erhalten. Chrome/Firefox bei 1600/1024 Pixeln, aktiv/inaktiv und Hover geprueft. Ersetzt die aeussere Rahmen-Gestaltung aus Punkt 27.

- [x] **29 — Geschwungener Home-Schriftzug:** lokale Schreibschrift (Segoe Script mit plattformabhaengigen Alternativen), 24 Pixel, nur fuer Home. Bibliotheksnavigation behaelt ihre normale Schrift; rahmenlose Darstellung, Ausrichtung, Hover und Tastaturfokus erhalten. Chrome/Firefox bei 1600/1024 Pixeln geprueft.

- [x] **30 — Navbar nach Bildreferenz:** durchgehende schwarze Kapsel mit weissem Home-Logo-Kreis, schlichten Textlinks und hellem Profil-Button. Schreibschrift und separate innere Navigationsbox entfernt. Chrome/Firefox bei 2424/1600/1280/1024 Pixeln mit sechs Eintraegen als DOM-Testaufbau, nativen Links und Profilmenue geprueft. Bis 1200 Pixeln zweite Linkzeile, bei 768 Pixeln native kompakte Navigation. Ersetzt die Desktop-Home-Gestaltung aus 27–29.

- [x] **31 — Bisherige Navbar-Farben erhalten:** neue Gesamtanordnung mit bisheriger dunkler Glasflaeche (#1c222bbd), 24-Pixel-Blur, Konturen, Bibliotheks-Icons, kraeftigerer Schrift und aktiver Unterstreichung kombiniert. Home-/Profilflaechen wieder dunkel, Logo hell und Profilavatar blau. Chrome/Firefox bei 2424/1600/1280/1024 Pixeln mit sechs Eintraegen als DOM-Testaufbau, nativen Links und Profilmenue geprueft.

- [x] **32 — Eigene Layouts fuer die Startseitenabschnitte:** flache Bibliothekskacheln, grosse Weiterschauen-Karten mit Fortschritt, horizontale Folgenkarten und kompakte Film- bzw. groessere Serienposter fuer Neu hinzugefuegt. Unterschiedliche Titelgroessen. Chrome/Firefox in Desktop-, Mobil- und TV-Ansicht mit den lokalen Film- und Seriendaten geprueft.

- [x] **33 — Startseite an Theme angeglichen:** Bibliothekslinks mit nativen Icons und dunkler Detailseitenflaeche, kleinere Titel, einheitliche Bildrundung und freistehende Titel bei Weiterschauen und Als Naechstes. Chrome und Firefox in Desktop-, Mobil- und TV-Ansicht geprueft, inklusive Bibliothekslink, Kartenmenue, Fortschritt und TV-Fokus.

- [x] **34 — Lesbare Kartenformen:** Meine Medien nutzt breite Panoramakarten mit den vorhandenen Bibliotheksbildern. Weiterschauen bleibt im 16:9-Format, Als Naechstes als geteilte Folgenkarte, Filme und Serien als gleich grosse Poster. Titel und Metadaten besser lesbar. In Chrome und Firefox auf Desktop sowie im Mobil- und TV-Layout geprueft.

- [x] **35 — Hover fuer Als Naechstes:** Vorschaubild eingerueckt, mehr Platz fuer Folgeninfos. Beim Hover hebt sich die gesamte Karte mit Bild und Text gemeinsam hervor. Tastatur- und TV-Fokus markieren die gesamte Karte.
- [x] **36 — Profil in der Navbar:** runder nativer Avatar als Menuebutton. Die Aktionen daneben rutschen nach rechts.

- [x] **37 — Folgenaktionen in der Karte:** Wiedergabe, Gesehen, Favorit und Mehr stehen unter den Folgeninfos statt auf dem Vorschaubild. Am Desktop in einer Zeile, mobil der vorhandene Play-Button. In Chrome/Firefox mit Favoritenwechsel, Tastaturmenue, mobiler Wiedergabe und TV-Fokus geprueft.

- [x] **38 — Einheitlicher Abstand am Folgenbild:** bei Karten mit integrierter Aktionsleiste 8 Pixel Abstand oben, unten, zum Seitenrand und zum Text. Motiv mittig zugeschnitten und an die Kartenhoehe angepasst. In Chrome/Firefox bei 1600, 1024 und 390 Pixeln auch mit zweizeiligem Titel geprueft.

- [x] **39 — Jellyfin Mistral Theme:** eigenstaendiger CSS-Build, native Navigation als Raster, eigene Farb- und Abstandsvariablen. Vorherige externe Basis und alte Build-Dateien entfernt.

- [x] **40 — Auswahlzustand der Bibliotheksnavigation:** dezente Flaeche fuer den aktiven Link statt gebogenem Schatten. Klickwelle ausgeblendet und Tastaturfokus auf Desktop bei 1600 und 1024 Pixeln in Chrome und Firefox geprueft.

- [x] **41 — Film-, Serien- und Startseitenansichten:** Bibliothekswerkzeuge gruppiert und Medienkarten mit gemeinsamer Bild- und Textflaeche gestaltet. Panoramakacheln, Weiterschauen und Als Naechstes haben eigene Kartenformen. Filmposter, Episodenbild und Spurauswahl sind in die Detailseiten eingebunden. Der Profilavatar hat auch im kompakten Header eine feste Groesse.

- [x] **42 — Leichtere Karten:** frei stehende Cover mit Titel und Metadaten direkt darunter. Die Aktionen bilden beim Desktop-Hover eine kompakte Gruppe. Beim Hover bewegt sich die ganze Karte. Weiterschauen zeigt einen schmalen Balken im Bild, Als Naechstes behaelt die integrierten Folgenaktionen.

- [x] **43 — Spotlight- und Bibliotheksschaltflaechen:** Spotlight gruppiert die Pfeile und zeigt Tastaturfokus in Mistrals Farben bei fester Groesse. In der Bibliothek hat nur die Wiedergabegruppe eine gemeinsame Flaeche. Filter, Sortierung, Ansicht und Seitennavigation verwenden flache Schaltflaechen.

## Noch nicht mit Hardware geprueft

- Echter Samsung-Tizen-Client; bisher lokale Browserpruefung mit Jellyfin-TV-Layout.

## Ausgelagert

Der bisherige dynamische Hero, sein Karussell, die Positionsanzeige und die frueheren clientseitigen Anpassungen gehoeren in das spaetere separate JS-Projekt. Sie sind kein Bestandteil der CSS-only-Installation.
