# Pruefprotokoll fuer Jellyfin Mistral Theme

## Mistral Navigation 0.1.0

- Über den lokalen Katalog auf Jellyfin 12.4.0 installiert und nach Neustart im Web-Header geprüft.
- Chrome und Firefox: mittiger Home-Link, rechte Bibliotheksleiste, Links zu vorhandenen Bibliotheken, aktive Bibliothek, Fokus beim Öffnen, Escape und Schließen durch Klick außerhalb. Zugriff auf das Profilmenü nach der Navigation geprüft.
- Die Desktop-Leiste passt bei 1024, 1440 und 1600 px. Im Mobil- und TV-Layout verwendet die Vorschau Jellyfins Standardnavigation.

## Mistral 1.3.0 und Jellyfin-Katalog

- Jellyfin Server 12.4.0 hat Spotlight 0.2.4.0, Seasons 0.2.2.0, Extras 0.1.1.0 und Search 0.1.0.0 aus einem lokalen Katalog installiert. Nach dem Neustart waren alle vier aktiv. Die native Web-Startdatei referenzierte jedes ausgelieferte Skript genau einmal. Die Prüfsummen der Release-ZIPs stimmen mit dem Manifest überein.
- Dank getrenntem Branding und separaten Bundles ließ sich Mistral CSS allein ausführen. In eigenen Browser-Kontexten funktionierten Spotlight, Seasons, Extras und Search auch jeweils allein mit ihren mitgelieferten Tokens.
- Chrome und Firefox zeigten Startseite, Filmbibliothek und Episodendetails ohne Seitenüberlauf. Chrome deckte 390, 820, 1024, 1440, 1920, 2560 und 3840 px ab. Firefox deckte 1440 und 1920 px ab. Die Screenshots von Startseite, Bibliothek, Suche, Detailansicht und TV-Layout wurden visuell geprüft.
- Live-Suche, Medienfilter, Leerzustand, Wechsel zur Jellyfin-Suche und Öffnen einer Detailseite in Chrome und Firefox geprüft. Chrome deckte dabei auch das Mobil- und TV-Layout ab. Die Suche lieferte Ergebnisse aus der lokalen Jellyfin-Testbibliothek.
- Im TV-Layout wechselte die Pfeiltaste den Suchfilter und Enter wählte ihn aus. In Chrome und Firefox auf dem Desktop wurden das Profilmenü, der Tonspurwechsel und die Wiedergabe geprüft. Bei Wiedergabeprüfung im Desktop- und TV-Layout lagen die Hinweise für Lautstärke und Zeitsprung innerhalb ihrer jeweiligen Flächen oberhalb der Player-Leiste.
- `npm test` mit drei bestandenen Checks. 21st.dev meldete für die Suchoberfläche keine Fehler oder Warnungen. Samsung-Tizen-Hardware und separat gebündelte Clients wurden nicht getestet.

Lokale Jellyfin-12.4.0-Instanz mit sechs kuenstlichen Filmen, einer Serie, Staffel und zwei Folgen. Fuer die Detail-Pruefung wurde ein synthetisches Logo, ein japanischer Originaltitel und eine lange, ausklappbare Beschreibung ergaenzt. Keine privaten Medien wurden eingelesen.

## Installation ohne eigenen Client-JavaScript-Code

Das Theme wird ausschliesslich ueber Jellyfins Server-Branding-CSS geladen. Die fruehere Script-Einbindung wurde aus der Testinstanz entfernt. Browserpruefung: kein Request nach dem frueheren Client-Skript und keine Hero- oder sonstigen JS-Hilfselemente. Der vorherige JS-Stand wurde vor dem Entfernen als separates Archiv gesichert und byteweise mit dem Original verglichen.

## Automatische Checks

`npm run build`, `npm test` und `git diff --check` bestanden. Drei Checks: gueltiges CSS mit nichtleeren Deklarationen, keine externen Asset-Imports oder eigenen Runtime-JS-Abhaengigkeiten, vollstaendig enthaltene Quellmodule.

## Browserpruefung

- Desktop 1600 x 1000, TV-Layout 1920 x 1080 und Mobilansicht 390 x 844.
- Film-, Serien- und Episodendetails ohne horizontalen Seitenueberlauf; Wiedergabebeschriftung aus dem nativen title-Attribut.
- Poster mit durchgaengig abgerundeten und abgeschnittenen Bildebenen.
- Profil- und SyncPlay-Menue geoeffnet: Icon-/Textabstand mindestens 12 Pixel; Text und SVG-Icons beim Hover hell (rgb 245, 245, 247).
- Episodenzeile beim Hover: Texte, Sekundaertexte und Symbole hell auf dunklem Hintergrund.
- Separates Filmlogo ausgeblendet; Originaltitel deutlich kleiner als Haupttitel.
- Lange Beschreibung ausgeklappt und nach unten gescrollt: durchgaengige dunkle Flaeche statt erneut sichtbar werdendem Motiv. Das Hintergrundmotiv ist auf den oberen Bereich begrenzt.
- Native Wiedergabe gestartet und pausiert; kompakte Player-Leiste und Einstellungsmenue geprueft.
- Lautstaerke-Tooltip auf Desktop und im TV-Layout bei 0, mittlerem Wert und 100: 12 Pixel Schrift, 26 Pixel Gesamthoehe, Text innerhalb der Flaeche, Tooltip oberhalb der Player-Leiste und innerhalb des Viewports. Schieberegler-Daumen separat skaliert.

## Grenzen

Kein echter Samsung-Tizen-Geraetetest. Aeltere Webengines, andere Jellyfin-Versionen, weitere Plugins und native Clients ohne Jellyfin-Web-Basis sind nicht durch diese Pruefung abgedeckt. Die visuelle SyncPlay-Menuepruefung ist kein Mehrgeraete-Test synchroner Wiedergabe.

Die laufende Aufgabenliste steht in BUGS.md.

## Erweiterte Pruefung von Version 0.6

- Film-, Serien- und Episodendetails sowie Detail-Kontextmenues in Chrome auf Desktop, TV und Mobil geprueft. In Firefox zusaetzlich Desktop-Film/-Serien/-Episodendetails und das Kontextmenue geprueft. Kein horizontaler Ueberlauf und keine Poster-/Textueberlagerung; weiterhin kein eigener Client-JavaScript-Request.
- Legacy-Action-Sheet separat vom MUI-Profilmenue geprueft: 20-Pixel-Icons am Desktop/Mobil bzw. 24 Pixel im TV-Modus, transparenter Iconhintergrund, mindestens 12 Pixel Abstand zum Text, Zeilen mindestens 44 bzw. 52 Pixel hoch. Der TV-Client behaelt die native Vollbild-Menuefuehrung.
- Karten beim Hover und waehrend eines echten Klicks auf die drei Punkte: Rahmen, Umrandung und Schatten der Kartenebenen pro Animationsframe aufgezeichnet. Chrome: 56 Frames, Firefox: 47 Frames, jeweils null Frames mit sichtbarem Kartenrahmen. Geprueft wurde dieser konkrete Klickablauf, keine Garantie fuer alle Kombinationen aus Plugins und Clients.
- Meine-Medien-Kachel in beiden Browsern: Titelfarbe vor und waehrend Hover identisch (rgb 245, 245, 247), Overlay transparent.
- Der schwebende Firefox-/Zen-PiP-Schalter ist Browser-UI. Die Theme-Datei enthaelt dafuer keinen vermeintlichen CSS-Fix. Browserkonfiguration wurde nicht veraendert.

## Episodenansicht 0.7

Mit einem echten Mehrspur-Testvideo (zwei AAC-Audiospuren und eingebetteter MOV_TEXT-Untertitelspur), einem 16:9-Vorschaubild, langem Episodentitel und japanischem Originaltitel geprueft. In Chrome auf Desktop, TV und Mobil sowie Firefox Desktop: alle drei Spurauswahlen sichtbar, nativer Wechsel von Audio/Untertitel funktioniert, Browser-Standardrahmen der Select-Elemente entfernt und Container einheitlich mindestens 70 Pixel hoch. Querformatbild und Titel ueberschneiden sich nicht. Der Inhaltsbereich unter dem Kopf nimmt die volle Breite ein. Lange Titel umbrechen ohne Ellipse oder horizontalen Ueberlauf. Kein eigener Client-JavaScript-Code.

## Sprache 0.7.1

Die zuvor getestete zusaetzliche Originaltitel-Zeile wird jetzt bewusst ausgeblendet. Japanische Test-Originaltitel wurden auch aus der lokalen Film-/Episoden-Metadatenbank und der Film-NFO entfernt. Firefox-Pruefung: kein sichtbarer Originaltitel und keine sichtbaren CJK-Zeichen auf den beiden betroffenen Detailseiten. Dies ist keine automatische Sprachpruefung oder Uebersetzung beliebiger Metadaten durch CSS.

## Zeitsprung-Anzeige 0.7.2

Native Suchleiste bei 2, 50 und 98 Prozent in Chrome Desktop, TV und Mobil sowie Firefox Desktop geprueft: 13-Pixel-Schrift, reine Zeitanzeige 34 Pixel hoch, innerhalb des Viewports und oberhalb der Player-Leiste. Kapitel-Markup mit und ohne echtes lokales Vorschaubild als DOM-Testaufbau in beiden Browsern geprueft: kleine Kapitelnummer und Zeit nebeneinander, Bildbreite 240 Pixel, Beschriftung unter dem Bild. Screenshots visuell geprueft. Dies prueft die CSS-Darstellung; die serverseitige Kapitel-/Trickplay-Erzeugung ist damit nicht getestet. Native Trickplay-Spriteabmessungen und Hintergrundkoordinaten werden nicht ueberschrieben.

## Spurauswahl 0.7.3

Chrome 158 und Firefox 159, jeweils Desktop 1600 x 1000, TV-Layout 1920 x 1080 und Mobilansicht 390 x 844 mit Touch: native Select-Flaechen decken den gesamten Container bis auf dessen 1-Pixel-Rahmen ab. Hit-Tests an Beschriftung, Innenrand und Pfeil treffen das Select. Echter Klick im Beschriftungsbereich mit anschliessendem Spurwechsel in allen sechs Varianten bestanden. Chrome Desktop oeffnet den gestalteten nativen Picker; dort auch Klick im Pfeilbereich und Auswahl einer Option geprueft. Das TV-Layout beider Browser oeffnet Jellyfins Action-Sheet und uebernimmt die ausgewaehlte Spur. Firefox Desktop/Mobil und Chrome Mobil verwenden das native Popup; Auswahl per Pfeiltaste/Enter nach dem Klick geprueft. Audio-/Untertitelwechsel, Tab-Fokus und fehlenden horizontalen Ueberlauf geprueft. Screenshots von Desktop-Picker, TV-Menue und geschlossenen Mobilfeldern visuell kontrolliert. Kein eigener Client-JavaScript-Code und kein echter Tizen-Geraetetest.

## Detailhintergrund 0.7.4

Film-, Serien- und Episodenseite in Chrome und Firefox jeweils Desktop, TV und Mobil geprueft (18 Kombinationen). Nur ein Seitenverlauf; itemBackdrop ohne Bild oder Pseudo-Verlauf, Inhaltswrapper transparent. Der Bildcontainer endet erst nach dem vollstaendig dunklen Ende des Verlaufs. Die Seite deckt ihren gesamten Scrollinhalt ab: Jellyfins feste Unterkante und Groessen-Containment wurden auf der Detailseite aufgehoben. Ausgeklappte lange Filmbeschreibung gescrollt und Screenshots visuell geprueft. Zusaetzlicher Darstellungscheck mit einer einfarbigen Hintergrund-Testflaeche in allen sechs Browser-/Layoutkombinationen: Pixelspalte wird bis zur Hintergrundfarbe (10,12,17) nur dunkler, kein erneutes Aufhellen an der ehemaligen Kante. Die Testflaeche ist kein ausgeliefertes Theme-Asset.

## Home-Button links 0.7.5

Chrome und Firefox bei 2424, 1600, 1200 und 1024 Pixel Fensterbreite: Home-Link links, Bibliotheksgruppe auf die Fenstermitte ausgerichtet, keine Ueberlappung mit Home oder Benutzeraktionen. Zwei zusaetzliche native Link-Kopien als DOM-Testaufbau ergaenzt, um die sechs Eintraege aus dem Nutzerbild nachzustellen. Home-Link per Hit-Test, echtem Klick und Tastaturfokus geprueft; Tab wechselt von Home zu Favoriten. Favoriten geoeffnet und per Home-Link zurueckgekehrt. Bei 768 Pixeln verwendet Jellyfin seine kompakte Navigation; kein horizontaler Seitenueberlauf. Desktop-Screenshots bei 2424 und 1024 Pixeln visuell geprueft. Kein eigener Client-JavaScript-Code.

## Breitere Player-Leiste 0.7.5

Echte Wiedergabe gestartet und pausiert. In Chrome und Firefox: 1360 Pixel Breite am Desktop (1600 x 1000), 1520 Pixel im TV-Layout (1920 x 1080), 370 Pixel mobil (390 x 844). Mittig ausgerichtet und Randabstand erhalten. Kompakte Hoehe weiterhin rund 80 Pixel am Desktop/Mobil bzw. 100 Pixel im TV-Modus. Kein echter Tizen-Geraetetest.


## Einheitliche Navigationshoehe 0.7.6

Home-Link und mittlere Navigation in Chrome und Firefox bei 2424, 1600, 1200 und 1024 Pixel Fensterbreite verglichen. Jeweils exakt 54 CSS-Pixel Aussenhoehe, gleiche Rundung (16 Pixel), Hintergrundfarbe und Schatten. Oberhalb der zweizeiligen Ansicht identische obere/untere Kante; bei 1024 Pixeln bleibt die Bibliotheksnavigation in ihrer eigenen Zeile. Gemeinsame Variablen fuer 5 Pixel Rahmen-Innenabstand und 42 Pixel Buttonhoehe. Sechs Eintraege durch zwei zusaetzliche native Link-Kopien als DOM-Testaufbau nachgestellt; Home-Link bleibt ausserhalb des Scrollcontainers anklickbar. Screenshot visuell kontrolliert.


## Rahmenloser Home-Link 0.7.7

Chrome und Firefox bei 1600 und 1024 Pixeln: transparenter Hintergrund, kein Rahmen/Schatten und keine Pseudo-Flaeche bzw. Unterstreichung in Normal-, Hover- und aktivem/inaktivem Zustand. Lokaler Display-Font-Stack mit 20 Pixeln/Gewicht 500, Logo 24 Pixel. Die 54-Pixel-Klickflaeche bleibt erhalten. Tastaturfokus sichtbar (2-Pixel-Outline); Tab wechselt zu Favoriten. Favoriten geoeffnet und per Home-Link zurueckgekehrt. Keine Ueberlappung mit der Bibliotheksnavigation, kein horizontaler Seitenueberlauf. Klickwelle fuer Home ausgeblendet. Screenshot visuell kontrolliert. Keine externen Fonts und kein eigener Client-JavaScript-Code.


## Schreibschrift fuer Home 0.7.8

Segoe Script ist auf dem Windows-Testsystem installiert. In Chrome und Firefox bei 1600 und 1024 Pixeln: nur Home verwendet den Schreibschrift-Font-Stack (24 Pixel, Gewicht 400); Favoriten behaelt die normale Schrift. Rahmenlose Darstellung in aktivem/inaktivem Zustand und beim Hover, Tab-Fokus, native Navigation und ausbleibende Ueberlappung/Seitenueberlauf erneut geprueft. Screenshot visuell kontrolliert. 54-Pixel-Klickflaeche bleibt erhalten. Die konkrete Fallback-Schrift auf anderen Betriebssystemen bzw. Tizen wurde nicht geprueft.


## Navbar nach Bildreferenz 0.8.0

Chrome und Firefox bei 2424/1600/1280/1024 Pixeln: aeussere schwarze Kapsel (72 Pixel hoch; bei 1024 Pixeln 128 Pixel mit zweiter Linkzeile), transparenter innerer Linkcontainer, weisser Home-Kreis 48 x 48 Pixel, heller Profil-Button. Zwei native Link-Kopien als DOM-Testaufbau fuer die sechs Eintraege aus den bisherigen Nutzerbildern. Keine Ueberlappung zwischen Logo, Links und rechten Aktionen; keine horizontale Seitenueberbreite. Home ist weiterhin per Hit-Test und echtem Klick bedienbar, Tab wechselt zu Favoriten. Favoriten-/Bibliotheksnavigation, helle aktive Bibliotheksbeschriftung und Oeffnen/Schliessen des Profilmenues geprueft. Bei 768 Pixeln bleibt Jellyfins kompakte Navigation erhalten. Desktop- und zweizeilige Screenshots visuell geprueft. Native TV-/Mobilnavigation wurde fuer dieses Desktop-Redesign nicht ersetzt.


## Bisherige Navbar-Oberflaechen 0.8.1

Chrome und Firefox bei 2424/1600/1280/1024 Pixeln: Slate-Glasfarbe #1c222bbd und Blur 24 Pixel, dunkle statt weisser Home-/Profilflaechen, Bibliotheks-Icons wieder sichtbar. Aktive Bibliothek mit hellem Text und 2-Pixel-Unterstreichung. Native Home-/Favoriten-/Bibliothekslinks, Tastaturreihenfolge und Profilmenue weiterhin bedienbar; keine Ueberlappung zwischen Logo, sechs Links als DOM-Testaufbau und rechten Aktionen. Kompakte Navigation bei 768 Pixeln unveraendert. Screenshot der Glasoptik visuell geprueft.


## Mistral 1.0.0

Der lokale Build verbindet sieben Quellmodule zu einer CSS-Datei mit etwa 52 KB. Die vorherige externe Basis, die alten CSS-Dateien und das dazugehoerige Build-Verfahren sind aus dem aktiven Quellbaum entfernt.

Chrome und Firefox: Startseite, Navigation mit zusaetzlichen Testlinks, Profilmenue, Folgenabstaende und Kontextmenue, Audioauswahl, Wiedergabe und Suchhinweis auf Desktop (1600 und 1024 Pixel) sowie die jeweils verfuegbaren Bedienelemente im Mobil- und TV-Layout geprueft. Film- und Seriendetails in beiden Browsern mit Hintergrundverlauf und geoeffnetem Kontextmenue geprueft. Filmuebersicht ausgeklappt und gescrollt. Kein echter Tizen-Geraetetest.

## Mistral 1.1.0

- Chrome und Firefox bei 1600, 390 und 1920 Pixeln im Desktop-, Mobil- und TV-Layout. Startseite, Film- und Serienbibliothek sowie Film-, Serien- und Episodendetails ohne horizontalen Seitenueberlauf.
- Desktop: Karten-Kontextmenue und Bibliotheksfilter geoeffnet, Audiospur in einer Folge gewechselt. Film und Serie: Titel und Beschreibung linksbuendig neben dem Poster. Bei Als Naechstes sind die Bildabstaende oben, unten und links je 8 Pixel.
- Mobil: Avatar 40 Pixel breit, Bibliothekswerkzeuge innerhalb des Viewports. TV: native Film- und Serienraster mit sichtbaren Kartenbeschriftungen. Kein Test auf Tizen-Hardware.
- Build und alle drei CSS-Tests bestanden. 21st.dev meldete fuer die geprueften Module keine Fehler oder Warnungen.

## Mistral Spotlight 0.1.0

- Chrome und Firefox mit aktivem Mistral CSS sowie mobil mit deaktiviertem Server-CSS. Der Ausschnitt nutzt in beiden Faellen dieselbe gebuendelte JavaScript-Datei.
- Echte lokale MP4-Trailerdatei im Demo-Jellyfin stumm abgespielt. Beim Pausieren und beim Verlassen der Startseite wird das Video entfernt. Bildmodus, automatischer Wechsel, manuelle Pfeile und Verlinkung zur nativen Detailseite geprueft.
- Gesehene oder angefangene Titel aus der Auswahlliste gefiltert, eine ungesehene Serie mit einer Testantwort geprueft. In Jellyfins TV-Layout sichtbarer Tastaturfokus und Titelwechsel mit Enter. Kein Test auf Tizen-Hardware.

## Mistral Spotlight 0.2.0

- Chrome und Firefox: Vorschau beginnt bei x=0 und y=0 und reicht bis zur rechten Fensterkante. Geprueft bei 1600 und 1024 Pixeln Desktop, 390 Pixeln Mobil und 1920 Pixeln im Jellyfin-TV-Layout sowie bei 1600 Pixeln mit dem Standarddesign.
- Die Navigation bleibt anklickbar. Die Bibliotheksreihen beginnen am Ende der Vorschau. Die Ausrichtung bleibt beim Aendern der Fensterbreite erhalten. Beim Wechsel zu den Favoriten wird Spotlight entfernt.
- Stummes Trailer-Autoplay, Bildwechsel und sichtbarer TV-Fokus in beiden Browsern erneut geprueft.

## Mistral Spotlight 0.2.1

- Kompakte Hoehe bei gleicher randloser Ausrichtung. In Chrome und Firefox beginnen die Bibliothekskarten bereits im ersten Bildschirm. Geprueft auf Desktop bei 1600 und 1024 Pixeln, mobil bei 390 und 320 Pixeln und im Jellyfin-TV-Layout bei 1920 Pixeln.
- Navigation und Vorschauaktionen sind erreichbar. Der Detaillink und die Steuerung ueberlappen sich auch bei 320 Pixeln nicht.

## Mistral CSS 1.1.2 und Spotlight 0.2.2

- Chrome und Firefox: Spotlight-Pfeile wechseln den Titel per Klick ohne Groessenaenderung oder tuerkisfarbenen Hintergrund. Tastaturfokus ist sichtbar und die Pfeiltasten sowie Enter funktionieren im TV-Layout. Eigenstaendiger Spotlight-Betrieb geprueft.
- In der Film- und Serienbibliothek bleibt die Werkzeugleiste bei 320 und 390 Pixeln innerhalb des Viewports. Filter, Sortierung und Ansichtsmenue in beiden Browsern geoeffnet und Tastaturfokus geprueft.

## Mistral Seasons 0.1.0

- Chrome und Firefox bei 1600 Pixeln auf Desktop, 390 Pixeln mobil und 1920 Pixeln im Jellyfin-TV-Layout. Oberflaeche im Standarddesign auch ohne Mistral CSS und Spotlight geprueft.
- Zwei Staffeln aus dem lokalen Demo-Jellyfin geladen. Schnelle Staffelwechsel mit verzoegerter Antwort, erneuter Versuch nach API-Fehler, Navigation zur Episodendetailseite und Rueckkehr zur nativen Ansicht nach Deaktivierung geprueft.
- Spoilerschutz verbirgt Bild, Titel und Beschreibung ungesehener Folgen auf der Serienseite. Gesehene Folgen behalten Titel und Bild. Schalter bleibt bei Neuladen gesetzt und ist per Enter im TV-Modus bedienbar.

## Mistral Seasons 0.2.0

- Serien-, Staffel- und Folgenansicht zeigen die Folgenliste im getoenten Glasstil. Der Einstieg neben der Wiedergabe springt zur Liste. Die direkt aufgerufene Demoseite von Staffel 2 waehlt Staffel 2 vor. Von dort aktualisiert ein Staffelwechsel auch die native Staffelansicht.
- Chrome und Firefox auf Desktop, Mobil und im TV-Layout. Direkter Einstieg, Tastaturfokus, Spoilerschutz, Folgenwechsel und eigenstaendiger Betrieb geprueft.

## Mistral CSS 1.2.0 und Extras 0.1.0

- Neutrale Graphitpalette auf Startseite, Bibliothek und Detailseiten geprueft. Berechneter Kontrast fuer Haupttext auf dem Seitenhintergrund 17,8:1, fuer Sekundaertext auf der Standardflaeche 9,6:1.
- Extras in Chrome und Firefox auf Desktop, Mobil und im TV-Layout geprueft. Lokale Trailer und Bonusvideos, Kategorien, Sprungmarke, Tastaturfokus und Zusammenspiel mit Seasons geprueft. Bonusvideo im nativen Jellyfin-Player gestartet, auch ohne Mistral CSS.
