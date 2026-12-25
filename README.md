# RoomDeck Music

**Musik aus YouTube Music im Apple-Music-Look – als Android-App fürs Handy, mit eigener TV-App für Samsung-Fernseher (Tizen), die direkt aus der Handy-App heraus auf den Fernseher kommt.**

Keine Werbung, keine Tracker, kein Abo. Auf Wunsch meldest du dich mit deinem YouTube-Music-Konto an und siehst dann deine gelikten Titel, Playlists, Alben und Interpreten. Das Handy holt Musik und Streams über einen eingebauten lokalen Server und spielt sie auf dem Handy oder – im gleichen WLAN – auf dem Fernseher ab.

**Download:** [Releases](https://github.com/zzu6404-crypto/roomdeck-music/releases/latest) – `RoomDeck-Music-1.5.2.apk` (Handy) und `RoomDeck-Music-TV-1.5.2.wgt` (TV, steckt zusätzlich in der Handy-App).

| Handy | Fernseher |
| --- | --- |
| ![Start](docs/screens/phone-home.png) | ![TV-Start](docs/screens/tv-home.png) |
| ![Player](docs/screens/phone-player.png) | ![Übernahme vom Handy](docs/screens/tv-handoff.png) |
| ![Songtext](docs/screens/phone-lyrics.png) | ![TV-Songtext](docs/screens/tv-lyrics.png) |
| ![Design & Einstellungen](docs/screens/phone-design.png) | ![TV-Player](docs/screens/tv-player.png) |

Weitere Bilder: [docs/screens](docs/screens) – u. a. Suche mit Vorschlägen (`phone-search-suggest.png`), Suche mit Filtern (`phone-search.png`), Warteschlange mit Werkzeugen und Verlauf (`phone-queue-tools.png`), Hell-Theme (`phone-home-light.png`), Rosé-Theme (`phone-home-rose.png`) sowie vom Fernseher Kopplung (`tv-pair.png`), Sammlung (`tv-collection.png`), Suche (`tv-search.png`), Entdecken (`tv-explore.png`), Mediathek (`tv-library.png`) und Warteschlange (`tv-queue.png`).

## Was neu ist in 1.5.2

- **Uhr am Fernseher bleibt nicht mehr stehen (RoomDeck Music TV 1.5.2):** Die Uhr liest jetzt die TV-Zeit über die Tizen-Zeit-API (`tizen.time.getCurrentDateTime()`) statt über `new Date()` – auf Tizen-Fernsehern kann `new Date()` nach dem Standby oder bei falscher Zeitzone danebenliegen oder stehenbleiben. Der Timer ist jetzt eine Kette aus einzelnen `setTimeout`-Aufrufen, die nach jedem Tick neu startet; jede Fernbedienungstaste, das Zurückkehren in die App, Fokus/Pageshow, ein Zeit- oder Zeitzonenwechsel am TV und ein Watchdog (alle 3 s) starten sie sofort neu. Steht `tizen.time` nicht zur Verfügung, gilt weiter `new Date()`. Die große Uhr der Startseite und die Uhr in der Kopfzeile werden beide aktualisiert; ein Fehler in einem Frame stoppt die Kette nicht.
- **Sonst unverändert:** Die Handy-App enthält denselben Code wie 1.5.1 (Version 1.5.2, versionCode 12); neu ist die TV-App im Paket.
- **Geprüft:** `scratch/clock-check.js` (Headless-Chromium mit nachgebildeter Tizen-Zeit) 18/18 für RoomDeck TV 3.2.1 und Music TV 1.5.2; Musik-Tests 55 + 168, Root-Tests 185 weiter grün.
- **Ehrliche Grenze:** Kein echter Fernseher. Ob die Uhr auf deinem Tizen-3.0-Gerät nach Standby durchläuft, zeigt erst das Gerät.

## Was neu ist in 1.5.1

- **Songtext repariert – auf Handy und TV:** Die zeitgestempelten Zeilen kommen jetzt über eine abgespeckte Anfrage an YouTube Music (`X-Goog-FieldMask`, Antwort rund **8 KB statt 640 KB**), damit die Übergabe an die WebView nicht mehr an der großen Antwort scheitert. Drei App-Kennungen (ANDROID_MUSIC 7.21.50 und 7.27.52, IOS_MUSIC 7.04.2) werden nacheinander probiert; scheitert die zeitgestempelte Abfrage, kommt Klartext von YouTube Music. Zusätzlich fragt die App als unabhängige Quelle **LRCLIB** (`/api/get`, dann ohne Album, dann `/api/search`) und zeigt zeitgestempelte oder reine Zeilen mit Quelle „LRCLIB“ an. Die Songtext-Logik steckt jetzt an einer Stelle (`www/js/core.js`, `RD.fetchLyrics`) und wird von beiden Apps benutzt; `lrclib.net` ist im Server erlaubt. Der Kopf im Handy-Sheet nennt die tatsächliche Quelle (YouTube Music oder LRCLIB).
- **Kein „10 Sekunden“-Song mehr am TV (und am Handy):** Die echte Länge kommt aus der Player-Antwort von YouTube (`videoDetails.lengthSeconds`, ersatzweise `approxDurationMs`) und vor dem Auflösen aus der Zeile („Interpret • Album • 4:56“). Meldet der TV-Player eine stark abweichende Länge (z. B. 10 s bei einem 4:56-Song), gilt die bekannte Länge – für Anzeige, Fortschritt, Spulen, Songtext-Sprung und die Musik-Widgets von RoomDeck TV.
- **Nebenbei:** `parseBoot` liest auch `EOM_VISITOR_DATA`; die Testattrappe liefert jetzt eine echte Player-Länge (20 s) zu einem 30-s-Testton, damit der Unterschied auffällt; `tests/test-core.js` 55 Prüfungen, `tests/test-ui.js` 168 Prüfungen.
- RoomDeck Music 1.5.1 (versionCode 11), RoomDeck Music TV 1.5.1 (Paket `roomdeckmt`, App-ID `roomdeckmt.home` unverändert).
- **Ehrliche Grenze:** Die Ursache auf deinem Gerät (zu große Antwort bzw. abgelehnte App-Kennung) ist aus der Sandbox nicht reproduzierbar; die Live-Abfragen aus der Sandbox liefern 49 zeitgestempelte Zeilen für „Hello“ (7 734 Bytes) und 63 LRCLIB-Zeilen (34 414 Bytes). Auf echtem Handy/TV lief 1.5.1 noch nicht.

## Was neu ist in 1.5.0

- **Musik-TV-App neu gebaut:** `RoomDeck-Music-TV-1.5.0.wgt` ist jetzt eine eigene Fernseher-Oberfläche (1920 × 1080, große Schrift, klarer Fokusrahmen, Fernbedienung) statt der hochskalierten Handy-Oberfläche. Eigene Dateien: `tv/index.html`, `tv/css/tv.css`, `tv/js/tv.js`; nur der YouTube-Music-Kern (`www/js/core.js`) wird geteilt. Die WGT enthält `config.xml`, `index.html`, `css/tv.css`, `js/core.js`, `js/tv.js`, `icon.png`. Statisches CSS, ES5, ohne CSS-Variablen, `backdrop-filter`, Grid, `gap` oder `inset` (Tizen 2.4 WebKit bis Tizen 3.0 / Chromium M47).
- **Songtext am TV als Vollbild:** Zeitgestempelte Zeilen in 60 px, die aktive Zeile hell und fett, die anderen gedimmt, automatisch zentriert. Ein Ticker (250 ms) sorgt zusätzlich zu `timeupdate` dafür, dass Hervorhebung und Zentrierung auch dann weiterlaufen, wenn der Fernseher nur wenige Zeitgeber-Ereignisse liefert. Der Fokusrahmen wandert mit der aktiven Zeile; mit den Pfeiltasten wählst du eine andere Zeile, **OK** springt dorthin, **Zurück** schließt. Zeitgestempelte Zeilen werden beim Titelwechsel vorgeladen; fehlen sie, erscheint der Klartext mit Hinweis. Der Songtext wird auch an das Handy und an RoomDeck TV weitergereicht.
- **Now-Playing in beide Richtungen:** Spielt der Fernseher, zeigt die Handy-App Titel, Cover, Fortschritt und „Läuft auf dem Fernseher“ im Mini-Player und im Player. Play/Pause, Weiter, Zurück, Stopp, Zufall, Wiederholen, Spulen und die Warteschlange steuern dann den Fernseher (`/tvcmd`). Spielt das Handy, zeigt der Fernseher unten „Läuft auf dem Handy“ mit **OK: übernehmen**.
- **„Auf TV“ mit einem Tipp:** Der Knopf im Handy-Player sendet Titel, Position, Warteschlange, Zufall und Wiederholen mit `autoplay:true` an `/tvstate`, stellt das Handy stumm (Audio entladen, Hintergrunddienst beendet) und der Fernseher übernimmt die Wiedergabe von selbst an derselben Stelle – der Ton kommt aus dem Fernseher. Startet der Fernseher den Ton ohne Tastendruck nicht, erscheint dort ein großer Knopf „Ton starten“. Mit **„Aufs Handy holen“** im Handy-Player geht es an derselben Stelle am Handy weiter.
- **RoomDeck TV zeigt auch TV-Wiedergabe:** Im TV-Modus schreibt die Handy-App den TV-Stand samt zeitgestempelten Songtextzeilen nach `/tvnow`; die Widgets von RoomDeck TV zeigen also, was gerade auf dem Fernseher läuft. Befehle von dort werden im TV-Modus an den Fernseher weitergereicht.
- **Neue Endpunkte im Handy-Server:** `/tvlive` (TV → Handy, mit `ageMs` für die Frische), `/tvcmd` (Handy → TV: `prev`, `toggle`, `next`, `stop`, `play`, `pause`, `seek`, `shuffle`, `repeat`, `qplay`, `qremove`). `/tvstate` trägt jetzt `autoplay`.
- RoomDeck Music 1.5.0 (versionCode 10), RoomDeck Music TV 1.5.0 (Paket `roomdeckmt`, App-ID `roomdeckmt.home` unverändert).
- **Ehrliche Grenze:** Die neue TV-App, die automatische Übernahme, der Songtext-Ticker und die Fernbedienung vom Handy sind in Headless-Chromium gegen Attrappen geprüft, nicht auf deinem UE55M6399. Ob Tizen 3.0 die große Schrift, den Fokus und die Songtext-Animation flüssig darstellt und ob der Fernseher `audio.play()` ohne Tastendruck erlaubt, kann nur der Fernseher zeigen.

## Was neu ist in 1.4.2

- **Fehler 118 gefunden – TV-Paket-IDs waren zu lang:** Tizen-TV-Paket-IDs müssen genau 10 alphanumerische Zeichen haben. `roomdeckmusictv3` (16) und `roomdecktv3` (11) waren ungültig; der TV brach nach `install start` in ~0,4 s mit `install failed[118]` ab, ohne `installing[…]`. Die Zufalls-ID `ZO5f4f49b34C2ecR` von Apps2Samsung war ebenfalls 16 Zeichen lang (Umbenennung behält die Länge). Die Musik-TV-App heißt jetzt `roomdeckmt` (App-ID `roomdeckmt.home`, 10 Zeichen); RoomDeck TV 3.1.2 heißt `roomdecktv` (`roomdecktv.home`).
- **Zertifikat für 2017er-TVs:** In Apps2Samsung unter **Einstellungen → Installieren → Signierung** **„Tizen certificate“** wählen (nicht Samsung – neu ausgestellte Samsung-Zertifikate hängen an der 2025er Root-CA, die 2017er-TVs ablehnen). Die alte Tizen-CA gilt bis 01.01.2027. Beweiskette: `roomdeck/docs/FEHLER-118.md` im RoomDeck-Repo.
- **TV-Schritt in der App:** nennt die neue App-ID, den Schalter „Unter neuer Paket-ID installieren“ (aus) und die Zertifikatsart; die neue Erklärung ersetzt die frühere SHA-512-/3.3.1-Vermutung.
- RoomDeck Music 1.4.2 (versionCode 9), RoomDeck Music TV 1.4.2 (steckt in der APK und wird unter `/tv.wgt` ausgeliefert).

## Was neu ist in 1.4.1

- **Musik spielt wieder:** 1.4.0 ließ den Hintergrunddienst selbst Audio-Fokus anfordern (`AUDIOFOCUS_GAIN`). Android entzog daraufhin dem WebView-`<audio>` den Fokus, das Audio pausierte sofort, die App meldete „pausiert“, der Dienst gab den Fokus frei – jeder Druck auf Play spielte nur etwa eine Millisekunde. `PlaybackService` fordert keinen Fokus mehr an und gibt keinen frei; den Fokus hält allein das Audio-Element. Benachrichtigung, MediaSession, Aufweck- und WLAN-Sperre sowie die TV-Übergabe bleiben unverändert.
- **TV-App für deinen Fernseher (UE55M6399, Tizen 3.0 / Chromium M47):** `RoomDeck-Music-TV-1.4.1.wgt` wird beim Bauen mit `scripts/tv-css.py` aus der gemeinsamen `app.css` erzeugt: alle 131 `var(--…)`-Stellen werden in statische Werte aufgelöst (inklusive Akzent-, Radius-, Glas- und Perl-Theme, 676 Zusatzregeln), Flex-`gap` bekommt Rand-Abstände für alte Engines, der Fortschrittsbalken wird ohne `var(--p)` per JavaScript gefüllt. `scratch/css-parity.js` vergleicht 16 824 berechnete Werte der Variablen-Fassung mit dem TV-Build: 0 Unterschiede. Die Handy-App nutzt weiterhin die normale `app.css`.
- **Apps2Samsung-Version im TV-Schritt:** Die App liest die installierte Apps2Samsung-Version und zeigt „Auf 3.3.3-beta aktualisieren“, wenn noch 3.3.1 läuft; der TV-Schritt nennt außerdem den Schalter **„Unter neuer Paket-ID installieren“** (aus lassen) und die richtige App-ID (in 1.4.2: `roomdeckmt.home`).
- RoomDeck Music 1.4.1 (versionCode 8), RoomDeck Music TV 1.4.1.

## Was neu ist in 1.4.0

- **Wiedergabe im Hintergrund:** RoomDeck Music verhält sich jetzt wie eine Musik-App: Lässt du die App weg oder geht der Bildschirm aus, spielt der Ton weiter. Ein Vordergrunddienst zeigt eine Benachrichtigung mit Play/Pause, Weiter und Zurück; die Zurück-Taste schiebt die App in den Hintergrund, statt sie zu schließen. Mit **Stopp** (in der Benachrichtigung oder in der App) endet die Wiedergabe, und der Titel wird entladen.
- **Songtext auf dem Fernseher bleibt an der richtigen Stelle:** Solange Musik läuft, meldet die App Spielstand, Position und Wiedergabegeschwindigkeit (auch nach dem Spulen und bei Tempowechsel) an ihren Server; RoomDeck TV 3.1.0 rechnet die Position damit weiter. Bei laufendem Dienst läuft die Übergabe direkt aus dem Hintergrunddienst.
- **Widgets nur bei Musik:** Beginnt oder stoppt die Wiedergabe, erscheinen bzw. verschwinden die TV-Widgets in RoomDeck TV. Beim Pausieren bleiben sie stehen.
- **TV-App neu verpackt (Fehler 118):** `RoomDeck-Music-TV-1.4.0.wgt` heißt jetzt `roomdeckmusictv3` (App-ID `roomdeckmusictv3.home`, Name `RoomDeckMusicTV`, `required_version="2.4"`, nur Internet). Der Helfer-Knopf öffnet **Apps2Samsung v3.3.3-beta** (ca. 42 MB, im Browser; RoomDeck 3.1.0 lädt dieselbe Version mit SHA-256-Prüfung), weil v3.3.1 neue Paket-IDs mit SHA-512 signierte, was Tizen 2.4 mit `install failed[118]` ablehnt (diese Erklärung war unvollständig – siehe 1.4.2 und `roomdeck/docs/FEHLER-118.md`).
- **Wenn 118 bleibt:** Apps2Samsung aktualisieren (in der App den Helfer laden), die alte App am TV selbst löschen, TV-Speicher prüfen (etwa 250 MB frei) und in Apps2Samsung ein Tizen-Zertifikat wählen (nicht Samsung). Ohne deinen TV ist nicht beweisbar, ob der Fehler weg ist.

## Was neu ist in 1.3.2

- **TV-App neu verpackt:** `RoomDeck-Music-TV-1.3.2.wgt` hat eine kleingeschriebene Paket-ID (`roomdeck.musictv`, App-ID `roomdeck.musictv.home`) und braucht nur noch das Recht „Internet“. Damit versuchen wir den Apps2Samsung-Fehler `install failed[118]` zu beheben (auf einem TV nicht geprüft). Die Handy-App enthält diese WGT und ist sonst wie 1.3.1.
- **Wenn 118 bleibt:** In Apps2Samsung die Option für eine neue Paket-ID ausschalten, die alte App am TV selbst entfernen (Apps-Liste → App halten → Entfernen), TV-Speicher prüfen (etwa 250 MB frei) und in Apps2Samsung ein Tizen-Zertifikat wählen (nicht Samsung).

## Was neu ist in 1.3.1

- **Songtext auf RoomDeck TV bleibt nicht mehr auf der ersten Zeile hängen:** RoomDeck TV rechnet die Spielposition jetzt ab dem eigenen Empfangszeitpunkt hoch und gleicht den Unterschied zwischen Handy- und TV-Uhr aus (vorher hielt eine falsch gehende TV-Uhr den Songtext auf der ersten Zeile fest). Die Handy-App schickt den Spielstand außerdem alle 0,7 s statt 1,5 s und meldet „spielt“ direkt über den Audio-Zustand.
- **Handy-App nicht mehr unter der Navigationsleiste:** Auf Android 15+ (Edge-to-Edge) hält RoomDeck Music die Oberfläche jetzt zwischen Statusleiste und Navigationsleiste – Tabs, Mini-Player und Sheets bleiben ganz sichtbar.
- **Widgets auf dem TV:** Größter Bereich (Titel & Cover / Steuerung / Fortschritt) und freie Größe kommen aus RoomDeck TV 3.0.2 und RoomDeck Studio 4.2.0 (siehe [RoomDeck-Repo](https://github.com/zzu6404-crypto/roomdeck/releases/latest)).
- Server meldet Version 1.3.1; sonst keine neuen Funktionen.

## Was neu ist in 1.3.0

- **Synchroner Songtext wie bei Apple Music und Spotify:** Die Zeile, in der du gerade bist, leuchtet auf – hell, fett und etwas größer; die anderen Zeilen sind gedimmt und leicht unscharf. Die Liste scrollt automatisch mit und hält die aktive Zeile in der Mitte. Tippst du eine Zeile an (auf dem TV: **OK**), springt der Song zu deren Zeitmarke. Instrumental-Pausen zeigen drei pulsierende Punkte. Die Zeitmarken kommen direkt aus YouTube Music (Quelle LyricFind bzw. Musixmatch, kein weiterer Dienst); fehlen sie für einen Titel, bleibt der Klartext mit einem Hinweis.
- **Stabile Kopplung:** Der Server-Schlüssel der Handy-App bleibt jetzt über Neustarts erhalten. Bisher wurde er bei jedem App-Start neu erzeugt, sodass Fernseher nach jedem Neustart neu gekoppelt werden mussten. **Einmalig nach dem Update:** TV-App bzw. RoomDeck TV einmal neu koppeln, weil der alte Schlüssel nicht mehr gilt.
- **RoomDeck TV (Glas-Startbildschirm):** Im TV-Sheet gibt es den neuen Abschnitt **3 · RoomDeck TV** – Code oben rechts in RoomDeck TV eingeben, **Verbinden**. Die Handy-App schickt dann Spielstand (Titel, Interpret, Position, Dauer, Wiedergabe/Pause) und die zeitgestempelten Songtextzeilen an ihren lokalen Server (`/tvnow`); RoomDeck TV holt sie im Sekundentakt und kann **Weiter, Zurück, Play/Pause und Stopp** per Fernbedienung schicken (`/tvnowcmd`). Die beiden Widgets (Player und Songtext) richtest du im RoomDeck Studio 4.0.0 unter **TV-App → Musik-Widgets** ein.
- **Hilfe bei der TV-Installation:** Abschnitt **4 · Wenn der TV „anderes Zertifikat“ meldet** im TV-Sheet und in der Installation unten – der Dialog „RoomDeck-Music-TV ersetzen?“ mit „Entfernen und installieren“ ist normal und kein Fehler der App.
- **TV-App (Musik) 1.3.0:** Songtext synchron in 42 px, aktive Zeile hervorgehoben und zentriert, Zeilen mit **OK** antippbar (springt zur Zeitmarke), Klartext-Fallback mit Hinweis; Server meldet Version 1.3.0.

## Was neu ist in 1.2.0

- **Klang & Wiedergabe:** Klangqualität jetzt getrennt für WLAN und Mobilfunk (Datensparmodus 64 kbit/s, Standard 128 kbit/s, Hoch 256 kbit/s). Neu: Überblendung (3, 6 oder 10 Sekunden: Ausblenden am Titelende, Einblenden am Start), Equalizer-Presets (Bass, Gesang, Höhen, Raum), Lautstärke-Normalisierung und Autoplay-Radio am Ende der Warteschlange.
- **Warteschlange:** Titel nach oben/unten verschieben, „Als Nächstes“ direkt hinter den laufenden Titel, „Zuletzt gespielt“-Verlauf in der Warteschlange, „In Warteschlange“ in Sammlungen.
- **Suche:** Vorschläge beim Tippen, Filter (Alle, Titel, Alben, Interpreten, Playlists, Videos) und „Zuletzt gesucht“.
- **Startseite:** „Kein Interesse“ blendet einzelne Reihen aus; im Design-Sheet lassen sie sich wieder einblenden.
- **Songtext:** Neuer Knopf im Player öffnet den Liedtext (nur Text, ohne Zeitstempel) auf dem Handy als Sheet und auf dem TV in großer Schrift.
- **Handy → TV:** „Auf TV“ im Player sendet Titel, Position, Warteschlange, Zufall und Wiederholen an den Fernseher. Die TV-App zeigt oben „Läuft auf dem Handy“ mit Titel und Position – **OK** übernimmt die Session an der gleichen Stelle.
- **TV-Bildschirmschoner:** Nach 45 Sekunden ohne Eingabe wird der TV gedimmt und das Bild wandert langsam (Pixel-Shift gegen Einbrennen); jede Fernbedienungstaste weckt ihn.
- **„Privat hören“:** schaltet das Speichern im lokalen Verlauf aus.
- **Design & Einstellungen:** jetzt **28 Gruppen in 9 Abschnitten** (vorher 21 in 7) – neu sind „Klang & Equalizer“ und „Privatsphäre“ sowie getrennte Qualität, Überblendung, Autoplay und TV-Bildschirmschoner.

## Was die App kann

- **Konto** (oben auf das Personen-Symbol tippen) – „Mit YouTube Music anmelden“ öffnet die Google-Anmeldeseite in einem Fenster der App. Alternativ „Cookie einfügen“ (Cookie-Header oder JSON mit `Cookie`, z. B. aus einem Browser-Export). Abmelden löscht die Zugangsdaten wieder vom Gerät.
- **Start** – persönliche Empfehlungen von YouTube Music (Stimmungen, Mixe, Charts) mit Begrüßung, Datum und optionaler Uhr; angemeldet mit deinem Kontonamen. „Kein Interesse“ blendet eine Reihe dauerhaft aus.
- **Entdecken** – Charts, Neuerscheinungen, Stimmungen & Genres.
- **Suche** – beim Tippen kommen Vorschläge von YouTube Music; Filter für Alle, Titel, Alben, Interpreten, Playlists und Videos; „Zuletzt gesucht“ beim leeren Feld; Treffer direkt aus YouTube Music.
- **Sammlung** – Playlist/Album/Künstler öffnen, „Abspielen“, „Zufall“ und „In Warteschlange“ (hängt alle Titel hinten an).
- **Mediathek** – angemeldet: Gelikte Titel, Playlists, Alben, Interpreten aus deinem YouTube-Music-Konto; dazu die zuletzt gehörten Titel (lokal gespeichert). Ohne Anmeldung: nur der lokale Verlauf plus Hinweis zur Anmeldung.
- **Player** – Cover, Titel, Interpret, Fortschrittsbalken mit Spulen, Zurück/Weiter, Zufall, Wiederholen (Aus / Alle / Ein Titel), Warteschlange, **Songtext** und **Auf TV**; Cover-Schein.
- **Warteschlange** – Springen, Entfernen, Verschieben (↑/↓), „Als Nächstes“, „Zuletzt gespielt“ in der Mediathek und unten im Queue-Sheet.
- **Autoplay-Radio** – läuft die Warteschlange aus, hängt die App (wenn Autoplay an ist) bis zu 25 Titel aus dem YouTube-Music-Radio zum letzten Titel an. Klappt das Radio nicht, sucht sie nach weiteren Titeln des Interpreten.
- **Klang** (Handy) – Equalizer-Presets und Lautstärke-Normalisierung über die Web-Audio-Schnittstelle des WebViews; Überblendung beim Titelwechsel; Qualitätsstufe je nach Netz (WLAN/Mobilfunk).
- **Mini-Player** – läuft beim Stöbern weiter.
- **Design & Einstellungen** – 28 Gruppen, alles sofort angewendet und dauerhaft gespeichert (Sleep-Timer gilt nur bis zum Neustart):
  - **Farben & Hintergrund:** Hintergrund (Aurora, Mitternacht, Rosé, Ozean, Glut, Graphit, OLED-Schwarz, Hell) · Akzentfarbe (Mint, Blau, Rosa, Bernstein, Violett, Koralle, Cyan, Limette, Orange, Weiß) · Glas-Stärke (Aus, Zart, Mittel, Kräftig)
  - **Schrift & Form:** Schriftart (Sans, Rund, Serif, Mono) · Schriftgröße (Klein, Normal, Groß, Sehr groß) · Ecken (Weich, Rund, Sehr rund, Kantig) · Abstände (Kompakt, Normal, Luftig)
  - **Karten & Cover:** Kartengröße (Klein, Mittel, Groß) · Cover-Größe im Player (Kompakt, Groß, Sehr groß) · Cover-Form (Abgerundet, Kreis, Eckig) · Cover-Schein (Aus, Zart, Mittel, Stark)
  - **Player:** Player-Hintergrund (Cover verschwommen, Farbverlauf, Schlicht) · Fortschrittsbalken (Dünn, Normal, Dick) · Equalizer-Balken im Mini-Player (An/Aus)
  - **Startseite:** Begrüßung (An/Aus) · Uhr (An/Aus) · Untertitel (An/Aus)
  - **Bewegung:** Animationen (An/Aus) · TV-Bildschirmschoner (An/Aus)
  - **Wiedergabe:** Qualität in WLAN & Stand (Datensparmodus 64 / Standard 128 / Hoch 256 kbit/s) · Qualität im Mobilfunk (dieselben Stufen) · Geschwindigkeit (0,75×, Normal, 1,25×, 1,5×) · Überblendung (Aus, 3, 6, 10 Sekunden) · Autoplay (An/Aus) · Sleep-Timer (Aus, 15, 30, 60 Minuten)
  - **Klang & Equalizer:** Equalizer (Aus, Bass, Gesang, Höhen, Raum) · Lautstärke-Normalisierung (An/Aus) – nur Handy
  - **Privatsphäre:** Privat hören (An/Aus) – nichts wird im lokalen Verlauf gespeichert
  - **Alles zurücksetzen** stellt die Standardwerte wieder her (ausgeblendete Start-Reihen bleiben ausgeblendet, bis du sie im Design-Sheet wieder einblendest).
- **Fernseher** (nur Handy-App) – TV koppeln und die TV-App per Apps2Samsung auf den Samsung-TV bringen.
- **TV-App** – eigene 1920×1080-Oberfläche mit Fernbedienung (Pfeile, OK, Zurück, Play/Pause): Start, Entdecken, Suche mit Filtern, Mediathek (inkl. Konto-Feeds), Sammlung, Warteschlange (Springen/Entfernen), Player mit Cover, Fortschritt und Steuerung, Vollbild-Songtext, Leiste **„Läuft auf dem Handy“** mit **OK: übernehmen**, eigene Now-Playing-Leiste unten. Kein Handy-Design-Sheet und kein Bildschirmschoner auf dem Fernseher; das Design wird in der Handy-App gepflegt.

## Was 1.3.0 bewusst nicht kann

Diese Punkte aus der Wunschliste sind **nicht** enthalten – teils, weil YouTube Music sie ohne Premium-Konto/DRM nicht hergibt, teils, weil sie einen eigenen Dienst oder sehr viel mehr Arbeit brauchen:

- **Lossless / Hi-Res:** Die App holt die höchste verfügbare AAC-Stufe (bis ~256 kbit/s). Verlustfreie oder Hi-Res-Streams liefert YouTube Music über diese Endpunkte nicht aus.
- **Spatial / Dolby Atmos, AV-Receiver, Bit-Exact, Passthrough, Lip-Sync:** nicht enthalten; die TV-App spielt den Ton, den der WebView des Fernsehers ausgibt.
- **Echtes Gapless, Beat-/Tempo-Übergänge (AutoMix):** Die Überblendung ist ein reines Lautstärke-Fade über den vorhandenen Titeln; AutoMix/Beatmatching gibt es nicht.
- **Offline-Downloads / Cache:** nicht enthalten; Wiedergabe braucht Internet (TV zusätzlich die geöffnete Handy-App).
- **KI-Funktionen („Ask Music“, Chat-Playlists, KI-Cover):** nicht enthalten – dafür bräuchte es einen KI-Dienst mit Schlüssel.
- **Wortgenaues Karaoke, Übersetzungen, Share-Cards:** Hervorgehoben wird die ganze aktuelle Zeile, nicht einzelne Wörter. Zeitgestempelte Zeilen gibt es nur für Titel, für die YouTube Music sie liefert (nicht für jeden Titel); sonst erscheint der Klartext ohne Hervorhebung.
- **Social, gemeinsame Playlists, Jam, Deep-Links, Jahresrückblick:** nicht enthalten.
- **Lockscreen-Vollplayer, Homescreen-Widgets, Car, Sprachsteuerung:** nicht enthalten; die App ist eine WebView-App mit eigenem Player. Im Hintergrund läuft ein Vordergrunddienst mit Benachrichtigung (Play/Pause, Weiter, Zurück) und MediaSession.
- **Multi-Account / Familienprofile, Alters-/Explicit-Filter, Profil-Ausschlüsse:** nicht enthalten; „Privat hören“ betrifft nur den lokalen Verlauf (YouTube selbst bekommt die Anfragen weiterhin).
- **TV (weiterhin nicht):** keine Netzwerk-Discovery (mDNS/Cast/AirPlay – Kopplung bleibt bei Code/ntfy), keine Party-Queue per QR-Code, keine Videowiedergabe (der Filter „Videos“ findet Video-Treffer, abgespielt wird nur der Ton), kein Betrieb ohne laufende Handy-App im gleichen WLAN (die TV-App holt Daten und Ton über den Handy-Server).

## Installation

### 1. Handy-App

1. `RoomDeck-Music-1.4.0.apk` aus den Releases herunterladen und auf dem Android-Handy installieren (Installation aus unbekannten Quellen erlauben).
2. App öffnen – ohne Konto nutzbar. Für die eigene Mediathek oben auf das Personen-Symbol tippen und anmelden.

### 2. Anmeldung mit YouTube Music

1. Oben auf das **Personen-Symbol** tippen → **„Mit YouTube Music anmelden“**.
2. Mit dem Google-Konto anmelden, das du für YouTube Music nutzt, und alle Schritte bestätigen, bis wieder `music.youtube.com` erscheint.
3. Das Fenster schließt sich; die App zeigt deinen Kontonamen und lädt deine Mediathek.
4. **Falls Google den Login im App-Fenster blockiert** („Dieser Browser oder diese App ist möglicherweise nicht sicher“): im selben Konto-Menü **„Cookie einfügen“** wählen und den Cookie-Header für `music.youtube.com` einfügen (enthält `SAPISID` bzw. `__Secure-3PAPISID`).
5. **Abmelden** entfernt Cookie und Kontoname wieder vom Gerät.

### 3. TV-App auf den Samsung-TV (aus der Handy-App)

1. Am TV den **Entwicklermodus** einschalten: **Apps** öffnen, auf der Fernbedienung **1 · 2 · 3 · 4 · 5** drücken (bei älteren Modellen: Apps → Zahnrad → Entwicklermodus), Entwicklermodus auf **Ein** stellen, TV neu starten.
2. Auf dem Handy **RoomDeck Music** öffnen → oben auf **TV** tippen.
3. **Apps2Samsung** öffnen (oder über den Knopf in der App herunterladen und installieren). Es muss **3.3.3-beta** sein; die App warnt, wenn noch 3.3.1 installiert ist.
4. In der App auf **„TV-App an Apps2Samsung senden“** tippen – Apps2Samsung öffnet sich mit der Adresse `http://<Handy-IP>:8787/tv.wgt`. Alternativ die Adresse kopieren und in Apps2Samsung unter **URL** einfügen.
5. In Apps2Samsung **Installieren** wählen und den Samsung-TV auswählen. Auf dem App-Blatt **„Unter neuer Paket-ID installieren“ ausgeschaltet lassen**. Unter **Einstellungen → Installieren → Signierung** **„Tizen certificate“** wählen (dein 2017er-TV nimmt die alte Tizen-CA an, aber keine neu ausgestellten Samsung-Zertifikate). Der TV muss im gleichen WLAN wie das Handy sein, und die Handy-App muss dabei geöffnet bleiben.
6. **Meldet der TV „Die installierte Kopie wurde mit einem anderen Zertifikat signiert“** (Dialog „RoomDeck-Music-TV 1.5.0 ersetzen?“): Das ist kein Fehler der App – Apps2Samsung signiert die `.wgt` für jeden Fernseher neu. Tippe auf **„Entfernen und installieren“**. Die alte Kopie und ihre Daten auf dem TV werden gelöscht, die App wird frisch installiert. Danach zeigt der TV wieder einen Code – kopple ihn unter **4 · TV mit dem Handy verbinden** neu. In Apps2Samsung unter **Einstellungen → Installieren** schaltest du **„Immer neues Zertifikat“** aus, dann behält derselbe TV sein Zertifikat und spätere Updates laufen ohne Nachfrage durch.

Bleibt es bei `install failed[118]`: Im Protokoll muss `app_id[roomdeckmt.home]` stehen (die App heißt im Paket `roomdeckmt`, genau 10 Zeichen – nötig für Tizen-TV). Steht dort `ZO5f…`, `PoKa1ridstO` oder `roomdeckmusictv3`, ist noch die alte TV-App bzw. eine Zufalls-ID aktiv. Wähle in Apps2Samsung unter **Einstellungen → Installieren → Signierung** **„Tizen certificate“**, schalte **„Unter neuer Paket-ID installieren“ aus**, lösche die alte Kopie am TV (Apps-Liste → App halten → Entfernen) und installiere `RoomDeck-Music-TV-1.5.0.wgt` neu (Apps2Samsung **3.3.3-beta**). Erscheint 118 erst **nach** `installing[…]`, schaffe Platz am TV (etwa 250 MB) und prüfe Datum/Uhrzeit. Die Untersuchung steht in `roomdeck/docs/FEHLER-118.md`.

Die TV-App (`.wgt`) ist in der Handy-App eingebaut und wird von dort im WLAN ausgeliefert – es wird kein PC und kein USB-Kabel gebraucht.

### 4. TV mit dem Handy verbinden

1. **RoomDeck Music TV** auf dem Fernseher starten – der TV zeigt einen 6-stelligen Code.
2. Auf dem Handy **TV** antippen, den Code eingeben, **Verbinden**.
3. Nach wenigen Sekunden erscheint die Musik auf dem Fernseher. Der TV merkt sich das Handy und übernimmt den Anmeldestatus des Handys.

### 5. RoomDeck TV (Glas-Startbildschirm) mit dem Handy verbinden

RoomDeck TV ist die zweite TV-App aus dem RoomDeck-Repo (eigener Glas-Startbildschirm mit Uhr, Datum, Kacheln und Musik-Widgets).

1. **RoomDeck TV 3.1.2** aus dem [RoomDeck-Release](https://github.com/zzu6404-crypto/roomdeck/releases/latest) (`RoomDeck-TV-3.1.2.wgt`) wie oben über Apps2Samsung (v3.3.3-beta) installieren und öffnen.
2. Oben rechts steht der 6-stellige TV-Code. Auf dem Handy **TV** antippen, zu **3 · RoomDeck TV** scrollen, Code eingeben, **Verbinden**.
3. Im **RoomDeck Studio 4.2.0** (gleiches Release) unter **TV-App → Musik-Widgets** den Player und/oder Songtext einschalten, im Vorschau-Bild verschieben und anpassen, dann **An TV senden**.
4. Musik in RoomDeck Music abspielen – der TV zeigt Titel, Cover, Fortschritt und den Songtext mit leuchtender Zeile. Du darfst die App verlassen oder den Bildschirm ausschalten, die Wiedergabe läuft weiter. Ohne laufende Musik sind die Widgets ausgeblendet. Mit den Pfeiltasten wechselst du zwischen Kacheln, Player-Knöpfen und dem Songtext; **OK** drückt den Knopf (Weiter, Zurück, Play/Pause, Stopp). Auf dem Songtext vergrößert **OK** das Widget zu einem Glas-Panel fast über den ganzen Bildschirm (Hintergrund und Kacheln verschwommen sichtbar); **OK** oder **Zurück** verkleinert wieder.

Die Kopplung für RoomDeck TV läuft wie bei der Musik-TV-App über `ntfy.sh` (Thema `rdtv-<code>`, Nachricht `RDMUSIC <LAN-Adresse> <Schlüssel>`); danach redet der TV direkt im WLAN mit dem Handy-Server.

### 6. Musik vom Handy auf den TV übergeben und den TV vom Handy steuern

1. Auf dem Handy einen Titel abspielen und im Player auf **Auf TV** tippen (Handy und TV sind gekoppelt, App geöffnet).
2. Der Fernseher übernimmt die Wiedergabe von selbst an derselben Stelle (Warteschlange, Zufall und Wiederholen kommen mit); der Ton kommt aus dem Fernseher, das Handy bleibt still und zeigt **„Läuft auf dem Fernseher“**. Erscheint am TV „Ton startet noch nicht“, dort **OK** auf **Ton starten** drücken.
3. Spielt der Fernseher (auch direkt über seine eigene Oberfläche), zeigt das Handy im Mini-Player und Player Titel, Cover und Fortschritt. Play/Pause, Weiter, Zurück, Stopp, Zufall, Wiederholen, Spulen und die Warteschlange im Handy steuern den Fernseher.
4. Mit **„Aufs Handy holen“** im Handy-Player stoppt der Fernseher und die Wiedergabe läuft an derselben Stelle am Handy weiter.
5. Spielt das Handy, zeigt der Fernseher unten **„Läuft auf dem Handy“**; **OK: übernehmen** übernimmt die Wiedergabe dort.

## Grenzen – bitte ehrlich wissen

- **Wiedergabe auf dem Handy nicht auf echter Hardware bestätigt.** Der Ablauf (frische `visitorData` über `/youtubei/v1/visitor_id`, dann Player-Anfrage mit `visitorData` und `X-Goog-Visitor-Id` an `VISIONOS 1.04` / `1.02` / `IOS_PRODUCER`) lieferte im Live-Test aus der Entwicklungsumgebung direkte AAC-Stream-URLs, ein Testvideo ließ sich per Range-Anfrage byteweise laden. Bei Musiktiteln schaltete YouTube die Rechenzentrums-IP der Entwicklungsumgebung mit „Melde dich an, damit wir sehen, dass du kein Bot bist“ ab. Ob dein Handy im Heimnetz jeden Titel ohne Anmeldung abspielt, ist deshalb offen – bitte nach dem Update ausprobieren. Klappt ein Titel nicht, hilft dort die Anmeldung.
- **1.3.0 ist hier nur mit Attrappen geprüft:** Der synchrone Songtext (Hervorhebung, Zentrierung, Zeilensprung, Klartext-Fallback) lief in Headless-Chromium gegen eine echte, zeitgestempelte YouTube-Music-Antwort (`fixtures/lyrics-timed.json.gz`, 35 Zeilen, Quelle LyricFind); die RoomDeck-TV-Brücke (`/tvnow`, `/tvnowcmd`) lief gegen einen Mock-Handy-Server. Die RoomDeck-TV-Widgets selbst (Player, Songtext, Fokus, Befehle) sind im RoomDeck-Repo mit Mock-Server und Headless-Chromium geprüft. Auf echtem Handy/TV mit echtem WebView und echtem Tizen-WebKit ist nichts davon ausprobiert (auch die 1.3.1-Fixes für TV-Songtext und Navigationsleiste sind nur im Headless-Browser bzw. per Code-Abgleich mit RoomDeck Studio geprüft) – besonders Equalizer/Web Audio kann auf älteren Geräten fehlen; dann zeigt die App einen Hinweis und spielt ohne Effekte weiter.
- **Songtext:** Zeitgestempelte Zeilen liefert YouTube Music über den `ANDROID_MUSIC`-Client (live mit zwei Titeln geprüft: 35 und 45 Zeilen, Quellen LyricFind und Musixmatch; bei einem dritten Titel lautete die Antwort „Der Songtext ist aktuell nicht verfügbar“). Nicht für jeden Titel verfügbar; dann zeigt die App den Klartext ohne Hervorhebung. Die Zeitmarken sind die Angaben von YouTube Music – bei Live-Versionen oder langen Instrumental-Teilen kann die Zeile leicht neben der Musik liegen. In der Musik-TV-App läuft der Songtext als Vollbild mit Ticker (250 ms) und Vorladen; RoomDeck TV rechnet die Position aus dem letzten Stand von Handy oder TV plus Uhrzeit hoch und gleicht etwa jede Sekunde ab.
- **RoomDeck TV (Widgets):** Die Widgets sind nur sichtbar, solange ein Titel geladen ist (auch pausiert) und beide Geräte im gleichen WLAN sind. Ohne Titel, nach Stopp, ohne Kopplung oder wenn das Handy länger als zwei Abfragen nicht antwortet, verschwinden sie und kommen zurück, sobald das Handy wieder antwortet. Der TV rechnet die Position aus dem letzten Stand plus Geschwindigkeit und Uhrzeit hoch und gleicht etwa jede Sekunde ab; gehen die Uhren stark auseinander, springt die Zeile beim nächsten Abgleich.
- **Stabile Kopplung:** Der Schlüssel wird jetzt beim ersten Start erzeugt und bleibt gespeichert. Alte Paarungen (RoomDeck Music TV und RoomDeck TV) müssen nach dem Update einmal neu gekoppelt werden.
- **Überblendung:** Nur Ausblenden am Titelende und Einblenden am Start des nächsten Titels; Titel werden nicht übereinander gemischt, Lücken zwischen Titeln bleiben.
- **TV-Kopplung und Sync:** Beide Geräte müssen im gleichen WLAN sein, die Handy-App muss laufen (die TV-App holt alle Daten und den Ton über den Handy-Server). Der Abgleich läuft über `/tvstate`, `/tvlive` und `/tvcmd` etwa im Sekundentakt; die TV-App sendet ihren Stand alle ~0,8 s, das Handy fragt jede Sekunde ab. Die Wiedergabe startet am TV automatisch; erlaubt ein Tizen-Gerät `audio.play()` ohne Tastendruck nicht, erscheint der Knopf „Ton starten“. Bleibt der TV länger als ~4,5 s still (oder ist er nicht erreichbar), verlässt das Handy den TV-Modus. Ein Handy, das gerade selbst spielt, hat Vorrang und stoppt den TV.
- **„Privat hören“:** Verhindert nur das Speichern im lokalen Verlauf („Zuletzt gespielt“) – die Anfragen gehen weiter an YouTube Music.
- **Anmeldung nicht auf echtem Gerät getestet:** Es gab hier kein Android-Handy mit Google-Konto. Der Login-Flow (WebView-Fenster → Cookies → Prüfung über `account_menu` mit `SAPISIDHASH`) und der Cookie-Fallback sind im Code und mit Tests gegen Attrappen geprüft, nicht gegen ein echtes Google-Konto. Google blockiert Anmeldungen in eingebetteten Browsern teilweise – dafür ist „Cookie einfügen“ gedacht. Kinderkonten mit Elternaufsicht werden nicht unterstützt.
- **Kein Test auf echtem Handy/Fernseher:** WebView-Ton, Fernbedienung auf Tizen, die Kopplung über ntfy und die Installation über Apps2Samsung sind hier nur mit Mocks (Headless-Chromium, lokale Server) geprüft. Die App ist mit derselben Signatur wie RoomDeck gebaut, damit sie sich wie gewohnt installieren lässt. Die neue Musik-TV-App ist eine eigene ES5-Oberfläche mit statischem CSS (ohne CSS-Variablen, Grid, `gap`, `backdrop-filter`), wurde aber nur in modernem Chromium gegen Attrappen geprüft – nicht auf einem echten Tizen-Fernseher (Chromium M47). Ob `audio.play()` dort ohne Tastendruck startet, Fokus und Schrift gut aussehen und der Songtext flüssig läuft, kann nur dein UE55M6399 zeigen.
- **Hintergrund-Wiedergabe nicht auf echtem Handy geprüft:** Der Vordergrunddienst (Benachrichtigung, MediaSession, Aufweck-Sperre, WLAN-Sperre, 30 Minuten Pause-Gnade) ist gebaut und in den Tests mit Brücken-Attrappe geprüft; die DEX-Datei enthält keine Audio-Fokus-Aufrufe mehr. Ob dein Handy die Wiedergabe bei ausgeschaltetem Bildschirm wirklich durchhält, kann nur dein Gerät zeigen.
- **Kopplung:** Der Code wird über den öffentlichen Dienst `ntfy.sh` ausgetauscht (nur LAN-Adresse + Schlüssel, keine Musikdaten, kein Konto). Dafür braucht das Handy kurz Internet – danach läuft alles im WLAN.
- **Werbefrei** heißt hier: Die App zeigt keine Werbung und keine Tracker. Die Musik kommt direkt aus den offiziellen YouTube-Music-Endpunkten, ohne YouTube-Werbung abzuspielen.
- Podcasts lassen sich öffnen, sind aber nicht auf Wiedergabe optimiert.

## So funktioniert es

```
Handy (Android)                                    Fernseher (Tizen)
┌──────────────────────────────┐                  ┌───────────────────────────┐
│ WebView lädt http://127.0.0.1│                  │ RoomDeck Music TV (WGT)   │
│  /app/index.html             │                  │  eigene TV-Oberfläche     │
│  = Handy-Oberfläche          │                  │  1920×1080, Fernbedienung │
│                              │   WLAN           │                           │
│ MusikServer (Java, Port 8787)│◄────────────────►│  XHR → /proxy, /stream    │
│  /proxy  → YouTube Music API │                  │  /tvstate ← Übergabe      │
│  /stream → Audio (Range)     │                  │  /tvnow   ← Handy spielt  │
│  /tvstate → Übergabe         │                  │  /tvlive  → TV-Stand      │
│  /tvnow → Stand + Zeilen     │                  │  /tvcmd   ← Fernbedienung │
│  /tvnowcmd ← RoomDeck TV     │                  └───────────────────────────┘
│  /tvlive → TV-Stand          │                    (RoomDeck TV: eigene App)
│  /tvcmd  → Fernbedienung     │
│  /tv.wgt → TV-App für Apps2  │
│  /ping                        │
└──────────────────────────────┘
```

- **Handy-Web-UI** (`www/`): ES5/HTML/CSS für die Android-WebView. Kein Framework, keine externen Schriften, keine CDN-Abhängigkeiten.
- **TV-Oberfläche** (`tv/`): eigenes `index.html`, statisches `css/tv.css` und `js/tv.js` (ES5, XHR, keine Promises), 1920 × 1080, auf den Bildschirm skaliert. Kein `backdrop-filter`, kein Grid, kein `gap`, keine CSS-Variablen. Nutzt nur `www/js/core.js` mit.
- **`www/js/core.js`**: YouTube-Music-Anfragen (WEB_REMIX, Client-Version und Visitor-Data frisch von `music.youtube.com`), Parser für Startseite/Charts/Neuerscheinungen/Suche (mit Filtern)/Sammlung/Mediathek-Feeds, Stream-Auswahl (AAC bevorzugt, Klangqualität wählbar), Player-Anfragen inkl. `visitor_id` sowie Vorschläge, Radio und Songtext (`next` sucht die `MPLYt…`-Kennung; `browse` mit `ANDROID_MUSIC` liefert zeitgestempelte Zeilen aus `timedLyricsModel.lyricsData.timedLyricsData`, `browse` mit `WEB_REMIX` den Klartext aus `musicDescriptionShelfRenderer`).
- **`www/js/app.js`**: Handy-Oberfläche, Player, Warteschlange mit Werkzeugen und Verlauf, 28 Design-/Wiedergabe-Optionen, Equalizer/Normalisierung/Überblendung, Autoplay-Radio, „Privat hören“, synchrones Songtext-Sheet (Hervorhebung, Auto-Zentrierung, Zeilensprung, Klartext-Fallback, 200-ms-Ticker), **TV-Modus** (Mini-Player und Player zeigen den TV-Stand, Fernbedienung per `/tvcmd`, „Aufs Handy holen“), **„Auf TV“** (sendet `autoplay:true`, stellt das Handy stumm), RoomDeck-TV-Brücke (Spielstand + Zeilen per `/tvnow`, Fernbedienbefehle per `/tvnowcmd`; im TV-Modus mit TV-Stand und weitergeleiteten Befehlen), Konto-Sheet, Mediathek, TV-Sheet mit RoomDeck-TV- und Zertifikat-Hilfe, TV-Kopplung. Die frühere TV-Variante derselben Datei (`RD_TV`) wird nicht mehr ausgeliefert.
- **`android/.../YtAuth.java`**: Anmeldung. Speichert Cookie und Kontoname nur lokal (`rdm_account`), erzeugt `SAPISIDHASH`-Header und hängt sie an Anfragen an `music.youtube.com` (auch im Proxy für den TV). Prüft den Login über `account/account_menu`.
- **`android/.../MusicServer.java`**: lokaler HTTP-Server. `/proxy` darf nur `music.youtube.com`, `www.youtube.com`, `youtubei.googleapis.com` (nur HTTPS); `/stream` nur `*.googlevideo.com` (nur HTTPS) und reicht `Range` durch. `/tvstate` nimmt die Übergabe des Handys an (nur mit dem Schlüssel, höchstens 256 KB; `autoplay:true` startet den TV von selbst) und gibt sie dem Musik-TV zurück. `/tvlive` nimmt den Stand der Musik-TV-App an (höchstens 256 KB) und hängt beim Abrufen `ageMs` an, damit das Handy einen verschwundenen TV erkennt. `/tvcmd` nimmt Fernbedienbefehle des Handys an (`prev`, `toggle`, `next`, `stop`, `play`, `pause`, `seek`, `shuffle`, `repeat`, `qplay`, `qremove`) und gibt sie dem TV als `{"cmds":[…]}` zurück. `/tvnow` nimmt den Spielstand inklusive Songtextzeilen für RoomDeck TV an (höchstens 64 KB); `/tvnowcmd` nimmt Befehle (`prev`, `toggle`, `next`, `stop`) von RoomDeck TV entgegen, die die Handy-App ausführt (im TV-Modus an den TV weiterreicht). Der Schlüssel wird beim ersten Start erzeugt und in den App-Einstellungen gespeichert; CORS ist für die TV-Zugriffe offen. `/ping` meldet Version, Login-Status und Kontoname an den TV.
- **`android/.../MainActivity.java`**: WebView, Login-Fenster (ohne `; wv`-Kennung, Popups bleiben im Fenster), JS-Brücke (`http`, `connectTv` → ntfy `rdm-tv-<code>`, `connectRoomTv` → ntfy `rdtv-<code>`, `openHelper`, `downloadHelper`, `openTvSource`, `copy`, `setTheme`, `netType`, `loginStatus`, `loginStart`, `loginPaste`, `loginLogout`), Zurück-Taste, `roomdeckmusic://tv?code=…`.
- **`tv/index.html`, `tv/css/tv.css`, `tv/js/tv.js` + `tv/config.xml` + `www/js/core.js`** → `RoomDeck-Music-TV-1.5.0.wgt` (Paket `roomdeckmt`, App-ID `roomdeckmt.home`, Name `RoomDeckMusicTV`, nur Internet). Die WGT wird in die APK eingebettet und unter `/tv.wgt` ausgeliefert. Die alte `scripts/tv-css.py` (CSS-Variablen-Auflösung für die früher geteilte Handy-UI) wird dafür nicht mehr gebraucht.
- **`android/.../PlaybackService.java`**: Vordergrunddienst für die Wiedergabe im Hintergrund (Benachrichtigung mit Zurück/Play-Pause/Weiter/Stopp, MediaSession, `PARTIAL_WAKE_LOCK`, `WIFI_MODE_FULL_HIGH_PERF`; seit 1.4.1 ohne eigenen Audio-Fokus). Er schreibt die Position alle 300 ms fort, fragt `/tvnowcmd` ab und schickt Befehle an die Seite (`window.__rdMediaCmd`); `MainActivity` reicht `playback`/`tvNow` der Seite an den Dienst weiter. `pushTv` schreibt `/tvnow` auch dann, wenn der Dienst gerade nicht läuft (z. B. Leerlauf-Meldung nach dem TV-Modus).

## Datenschutz

- Keine Werbe-IDs, keine Analyse, keine externen Schriften oder Skripte.
- Die Anmeldung ist freiwillig. Cookie und Kontoname liegen nur lokal auf dem Gerät und werden nur an `music.youtube.com` (und über den Handy-Proxy für den TV) gesendet. „Abmelden“ löscht beides.
- Einstellungen, Verlauf, ausgeschlossene Start-Reihen, Suchverlauf und TV-Kopplung bleiben lokal auf dem Gerät. „Privat hören“ stoppt das Speichern neuer Verlaufseinträge; „Zuletzt gesucht“ lässt sich in der Suche leeren.
- Der Player-Stand für „Auf TV“ (Titel, Position, Warteschlange), der TV-Stand (`/tvlive`) und Fernbedienbefehle (`/tvcmd`) bleiben im Speicher des Handy-Servers und gehen nur im lokalen WLAN zwischen Handy und TV hin und her.
- Ansichten/Suchen gehen direkt vom Gerät an YouTube Music (kein eigener Server dazwischen).
- Beim Koppeln wird einmalig `RDMUSIC <LAN-Adresse> <Schlüssel>` an das ntfy-Thema `rdm-tv-<code>` (Musik-TV-App) bzw. `rdtv-<code>` (RoomDeck TV) gesendet; der Schlüssel bleibt auf dem Handy gespeichert, solange die App installiert ist.
- Der Spielstand für RoomDeck TV (Titel, Interpret, Position, Dauer, Songtextzeilen) liegt nur im Speicher des Handy-Servers und wird nur im lokalen WLAN an den TV gegeben. Die zeitgestempelten Songtextzeilen kommen wie der übrige Songtext direkt von YouTube Music; es ist kein zusätzlicher Songtext-Dienst beteiligt.

## Bauen & testen

Voraussetzungen: JDK 17+, Android SDK (Platform 35, Build-Tools 35.0.0), Python 3 mit Pillow, Node 18+.

```bash
# Icons (TV 512 px + Android-Mipmaps)
python3 scripts/make-icons.py

# TV-Widget (.wgt) + Einbetten in die APK-Assets
bash scripts/build-tv-wgt.sh

# APK (aapt2 → javac → d8 → zipalign → apksigner); Signatur: ../signing/roomdeck.keystore
bash scripts/build-apk.sh
```

Ergebnisse landen in `../dist/`: `RoomDeck-Music-1.5.0.apk` und `RoomDeck-Music-TV-1.5.0.wgt`.

Die APK ist mit demselben Schlüssel signiert wie RoomDeck (SHA-256 `1ac986fe…`). Baut GitHub Actions später eine neue Version, wird dafür ein eigener Schlüssel erzeugt – es sei denn, im Repository ist das Secret `MUSIC_KEYSTORE_BASE64` hinterlegt.

```bash
# Parser-Tests gegen echte YouTube-Music-Antworten (fixtures/*.json.gz)
node tests/test-core.js

# Oberflächen-Tests in Headless-Chromium (Playwright) mit Mock für YouTube Music,
# Proxy, Stream und ntfy; schreibt die Bilder nach docs/screens/
node tests/test-ui.js
```

Die Tests (43 Parser-Prüfungen, 164 Oberflächen-Prüfungen) decken Parser (inkl. Vorschläge, Radio, Suche mit Filtern, Songtext und zeitgestempeltem Songtext `ANDROID_MUSIC`), Player-Anfragen mit `visitorData`, Qualitätswahl, Mediathek-Feeds, Konto-Sheet, komplettes Handy-Bedienfließen inkl. JS-Brücken-Stub, alle 28 Einstellungsgruppen samt Persistenz und Zurücksetzen, „Kein Interesse“, „Privat hören“, Warteschlange mit Verschieben/„Als Nächstes“/Verlauf, Suche mit Vorschlägen/Filtern/Verlauf, synchrones Songtext-Sheet (Hervorhebung, Zentrierung, Zeilensprung, Klartext-Fallback), die 1.4.0-Meldungen an die Brücke, RoomDeck-TV-Brücke (`/tvnow`-Spielstand mit Zeilen, Fernbedienbefehle über `/tvnowcmd`), TV-Sheet inkl. RoomDeck-TV-Kopplung und Zertifikat-Hilfe sowie in 1.5.0: **TV-Modus am Handy** („Auf TV“ mit `autoplay:true`, Handy stumm, TV-Anzeige, Fortschritt, Steuerung per `/tvcmd`, Songtext vom TV, `/tvnow` mit TV-Stand und Zeilen, Weiterleiten der RoomDeck-TV-Befehle, TV-Warteschlange, „Aufs Handy holen“) und die **neue TV-App** (Kopplung, Regale, Fokus mit Pfeilen, Sammlung, Banner mit OK-Übernahme, automatische Übernahme, Wiedergabe über `/stream`, `/tvlive`, Vollbild-Songtext mit 60-px-Zeilen, Hervorhebung, Zentrierung, Ticker, OK-Sprung, Klartext-Fallback, `/tvcmd`-Befehle, Warteschlange mit Springen/Entfernen, Suche mit Filtern, Entdecken, Mediathek, „Läuft auf dem Handy“ aus `/tvnow` mit Übernahme). Sie ersetzen keinen Test auf echter Hardware und keinen echten YouTube-Abruf; der Hintergrunddienst selbst ist nur gebaut und statisch geprüft.

## Projektstruktur

```
www/                  gemeinsame Web-UI (index.html, css/app.css, js/core.js, js/app.js)
android/              Android-Projekt (Manifest, Java, Ressourcen, Icons, eingebettete Assets)
tv/                   eigene TV-App (config.xml, icon.png, index.html, css/tv.css, js/tv.js)
scripts/              build-tv-wgt.sh, build-apk.sh, make-icons.py, tv-css.py (Altbestand)
tests/                test-core.js, test-ui.js
fixtures/             echte YouTube-Music-Antworten (WEB_REMIX) als Testgrundlage (.json.gz)
docs/screens/         Screenshots aus den UI-Tests (Mock-Covertitel)
```

## Bedienung

- **Handy:** Tippen; Zurück-Taste schließt Player/Ebenen oder springt aus einer Sammlung zurück. Im Player öffnen die Knöpfe oben rechts Songtext (Textsymbol), „Auf TV“ (Bildschirm) und die Warteschlange.
- **TV-Fernbedienung:** Pfeiltasten bewegen den Fokus (auch zwischen Kopfzeile, Inhalt und Now-Playing-Leiste), **OK** aktiviert, **Zurück** schließt Player/Ebenen oder geht zur Startseite, **Play/Pause** schaltet die Wiedergabe. In der Suche öffnet **OK** auf dem Eingabefeld die Bildschirmtastatur, **Zurück** schließt sie. Auf der Leiste **„Läuft auf dem Handy“** genügt **OK** auf **OK: übernehmen**. Im Vollbild-Songtext folgt der Fokusrahmen der aktiven Zeile; Pfeiltasten wählen eine andere Zeile, **OK** springt zu deren Zeitmarke, **Zurück** schließt den Text. Im Player springen die Pfeiltasten links/rechts auf dem fokussierten Fortschrittsbalken 10 Sekunden vor/zurück. Handy: Tippen auf eine Zeile im Songtext springt ebenfalls dorthin.
