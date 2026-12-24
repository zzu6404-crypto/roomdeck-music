# RoomDeck Music

**Musik aus YouTube Music im Apple-Music-Look – als Android-App fürs Handy, mit eigener TV-App für Samsung-Fernseher (Tizen), die direkt aus der Handy-App heraus auf den Fernseher kommt.**

Keine Werbung, keine Tracker, kein Abo. Auf Wunsch meldest du dich mit deinem YouTube-Music-Konto an und siehst dann deine gelikten Titel, Playlists, Alben und Interpreten. Das Handy holt Musik und Streams über einen eingebauten lokalen Server und spielt sie auf dem Handy oder – im gleichen WLAN – auf dem Fernseher ab.

**Download:** [Releases](https://github.com/zzu6404-crypto/roomdeck-music/releases/latest) – `RoomDeck-Music-1.2.0.apk` (Handy) und `RoomDeck-Music-TV-1.2.0.wgt` (TV, steckt zusätzlich in der Handy-App).

| Handy | Fernseher |
| --- | --- |
| ![Start](docs/screens/phone-home.png) | ![TV-Start](docs/screens/tv-home.png) |
| ![Player](docs/screens/phone-player.png) | ![Übernahme vom Handy](docs/screens/tv-handoff.png) |
| ![Songtext](docs/screens/phone-lyrics.png) | ![TV-Songtext](docs/screens/tv-lyrics.png) |
| ![Design & Einstellungen](docs/screens/phone-design.png) | ![TV-Player](docs/screens/tv-player.png) |

Weitere Bilder: [docs/screens](docs/screens) – u. a. Suche mit Vorschlägen (`phone-search-suggest.png`), Suche mit Filtern (`phone-search.png`), Warteschlange mit Werkzeugen und Verlauf (`phone-queue-tools.png`), Hell-Theme (`phone-home-light.png`), Rosé-Theme (`phone-home-rose.png`), TV-Bildschirmschoner (`tv-dim.png`), TV-Design (`tv-design.png`).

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
- **TV-App** – 1920×1080-Oberfläche mit Fernbedienungssteuerung (Pfeile, OK, Zurück, Play/Pause), Warteschlange, Design, Konto-Status, Mediathek (inkl. angemeldeter Feeds), Suche mit Filtern, Songtext in großer Schrift, Übernahme-Banner vom Handy und Bildschirmschoner.

## Was 1.2.0 bewusst nicht kann

Diese Punkte aus der Wunschliste sind **nicht** enthalten – teils, weil YouTube Music sie ohne Premium-Konto/DRM nicht hergibt, teils, weil sie einen eigenen Dienst oder sehr viel mehr Arbeit brauchen:

- **Lossless / Hi-Res:** Die App holt die höchste verfügbare AAC-Stufe (bis ~256 kbit/s). Verlustfreie oder Hi-Res-Streams liefert YouTube Music über diese Endpunkte nicht aus.
- **Spatial / Dolby Atmos, AV-Receiver, Bit-Exact, Passthrough, Lip-Sync:** nicht enthalten; die TV-App spielt den Ton, den der WebView des Fernsehers ausgibt.
- **Echtes Gapless, Beat-/Tempo-Übergänge (AutoMix):** Die Überblendung ist ein reines Lautstärke-Fade über den vorhandenen Titeln; AutoMix/Beatmatching gibt es nicht.
- **Offline-Downloads / Cache:** nicht enthalten; Wiedergabe braucht Internet (TV zusätzlich die geöffnete Handy-App).
- **KI-Funktionen („Ask Music“, Chat-Playlists, KI-Cover):** nicht enthalten – dafür bräuchte es einen KI-Dienst mit Schlüssel.
- **Synchronisierte Songtexte, Übersetzungen, Share-Cards:** Der Songtext kommt als reiner Text von YouTube Music (Quelle LyricFind), ohne Zeitmarken, Hervorhebung oder Scroll-Sync.
- **Social, gemeinsame Playlists, Jam, Deep-Links, Jahresrückblick:** nicht enthalten.
- **Lockscreen-Player, MediaSession, Widgets, Car, Sprachsteuerung:** nicht enthalten; die App ist eine WebView-App mit eigenem Player.
- **Multi-Account / Familienprofile, Alters-/Explicit-Filter, Profil-Ausschlüsse:** nicht enthalten; „Privat hören“ betrifft nur den lokalen Verlauf (YouTube selbst bekommt die Anfragen weiterhin).
- **TV:** kein Fernbedienungs-Modus am Handy, kein Echtzeit-Sync von TV-Änderungen zurück aufs Handy, keine Netzwerk-Discovery (mDNS/Cast/AirPlay – Kopplung bleibt bei Code/ntfy), keine Party-Queue per QR-Code, keine Videowiedergabe (der Filter „Videos“ findet Video-Treffer, abgespielt wird aber nur der Ton).

## Installation

### 1. Handy-App

1. `RoomDeck-Music-1.2.0.apk` aus den Releases herunterladen und auf dem Android-Handy installieren (Installation aus unbekannten Quellen erlauben).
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
3. **Apps2Samsung** öffnen (oder über den Knopf in der App herunterladen und installieren).
4. In der App auf **„TV-App an Apps2Samsung senden“** tippen – Apps2Samsung öffnet sich mit der Adresse `http://<Handy-IP>:8787/tv.wgt`. Alternativ die Adresse kopieren und in Apps2Samsung unter **URL** einfügen.
5. In Apps2Samsung **Installieren** wählen und den Samsung-TV auswählen. Der TV muss im gleichen WLAN wie das Handy sein, und die Handy-App muss dabei geöffnet bleiben.

Die TV-App (`.wgt`) ist in der Handy-App eingebaut und wird von dort im WLAN ausgeliefert – es wird kein PC und kein USB-Kabel gebraucht.

### 4. TV mit dem Handy verbinden

1. **RoomDeck Music TV** auf dem Fernseher starten – der TV zeigt einen 6-stelligen Code.
2. Auf dem Handy **TV** antippen, den Code eingeben, **Verbinden**.
3. Nach wenigen Sekunden erscheint die Musik auf dem Fernseher. Der TV merkt sich das Handy und übernimmt den Anmeldestatus des Handys.

### 5. Musik vom Handy auf den TV übernehmen

1. Auf dem Handy einen Titel abspielen und im Player auf **Auf TV** tippen (Handy und TV sind verbunden, Handy-App bleibt geöffnet).
2. Auf dem Fernseher erscheint oben das Banner **„Läuft auf dem Handy“** mit Titel und Position.
3. Mit der Fernbedienung auf **OK: übernehmen** gehen und **OK** drücken – der TV spielt den Titel an der gleichen Stelle weiter, mit Warteschlange, Zufall und Wiederholen vom Handy.

## Grenzen – bitte ehrlich wissen

- **Wiedergabe auf dem Handy nicht auf echter Hardware bestätigt.** Der Ablauf (frische `visitorData` über `/youtubei/v1/visitor_id`, dann Player-Anfrage mit `visitorData` und `X-Goog-Visitor-Id` an `VISIONOS 1.04` / `1.02` / `IOS_PRODUCER`) lieferte im Live-Test aus der Entwicklungsumgebung direkte AAC-Stream-URLs, ein Testvideo ließ sich per Range-Anfrage byteweise laden. Bei Musiktiteln schaltete YouTube die Rechenzentrums-IP der Entwicklungsumgebung mit „Melde dich an, damit wir sehen, dass du kein Bot bist“ ab. Ob dein Handy im Heimnetz jeden Titel ohne Anmeldung abspielt, ist deshalb offen – bitte nach dem Update ausprobieren. Klappt ein Titel nicht, hilft dort die Anmeldung.
- **1.2.0 ist hier nur mit Attrappen geprüft:** Equalizer, Normalisierung, Überblendung, Autoplay-Radio, Vorschläge, Filter, Songtext, „Auf TV“ und der TV-Banner liefen in Headless-Chromium gegen nachgebaute Server-Antworten (echte Antworten als Fixtures für Radio, Vorschläge, Songtext und gefilterte Suche). Auf echtem Handy/TV mit echtem WebView und echtem Tizen-WebKit ist nichts davon ausprobiert – besonders Equalizer/Web Audio kann auf älteren Geräten fehlen; dann zeigt die App einen Hinweis und spielt ohne Effekte weiter.
- **Songtext:** kommt nur als Text von YouTube Music (LyricFind) – nicht für jeden Titel verfügbar, keine Zeitmarken, kein Mitscrollen. Auf dem TV bleibt der Text stehen und läuft nicht mit.
- **Überblendung:** Nur Ausblenden am Titelende und Einblenden am Start des nächsten Titels; Titel werden nicht übereinander gemischt, Lücken zwischen Titeln bleiben.
- **„Auf TV“:** Nur in eine Richtung (Handy → TV). Der TV pollt den Stand alle 2,5 Sekunden, solange er auf der Startseite ist; Änderungen auf dem TV gehen nicht zurück aufs Handy. Beide Geräte müssen im gleichen WLAN sein und die Handy-App muss laufen.
- **„Privat hören“:** Verhindert nur das Speichern im lokalen Verlauf („Zuletzt gespielt“) – die Anfragen gehen weiter an YouTube Music.
- **Anmeldung nicht auf echtem Gerät getestet:** Es gab hier kein Android-Handy mit Google-Konto. Der Login-Flow (WebView-Fenster → Cookies → Prüfung über `account_menu` mit `SAPISIDHASH`) und der Cookie-Fallback sind im Code und mit Tests gegen Attrappen geprüft, nicht gegen ein echtes Google-Konto. Google blockiert Anmeldungen in eingebetteten Browsern teilweise – dafür ist „Cookie einfügen“ gedacht. Kinderkonten mit Elternaufsicht werden nicht unterstützt.
- **Kein Test auf echtem Handy/Fernseher:** WebView-Ton, Fernbedienung auf Tizen, die Kopplung über ntfy, die Installation über Apps2Samsung und der Bildschirmschoner sind hier nur mit Mocks (Headless-Chromium, lokale Server) geprüft. Die App ist mit derselben Signatur wie RoomDeck gebaut, damit sie sich wie gewohnt installieren lässt.
- **Nur mit geöffneter Handy-App:** Der lokale Server läuft, solange die App auf dem Handy geöffnet ist (der Bildschirm bleibt während der Nutzung an). Musik läuft auf dem Handy im Vordergrund; auf dem TV wird der Ton vom Handy durchgereicht – das Handy muss also an bleiben und im WLAN sein.
- **Kopplung:** Der Code wird über den öffentlichen Dienst `ntfy.sh` ausgetauscht (nur LAN-Adresse + Zufallsschlüssel, keine Musikdaten, kein Konto). Dafür braucht das Handy kurz Internet.
- **Werbefrei** heißt hier: Die App zeigt keine Werbung und keine Tracker. Die Musik kommt direkt aus den offiziellen YouTube-Music-Endpunkten, ohne YouTube-Werbung abzuspielen.
- Podcasts lassen sich öffnen, sind aber nicht auf Wiedergabe optimiert.

## So funktioniert es

```
Handy (Android)                                    Fernseher (Tizen)
┌──────────────────────────────┐                  ┌───────────────────────────┐
│ WebView lädt http://127.0.0.1│                  │ RoomDeck Music TV (WGT)   │
│  /app/index.html             │                  │  1920×1080 Web-UI         │
│  = gemeinsame Web-UI         │                  │                           │
│                              │   WLAN           │                           │
│ MusikServer (Java, Port 8787)│◄────────────────►│  XHR → /proxy, /stream    │
│  /proxy  → YouTube Music API │                  │  /tvstate → Handy-Stand   │
│  /stream → Audio (Range)     │                  │  ntfy-Poll nur beim       │
│  /tvstate → Player-Stand     │                  │  Koppeln                  │
│  /tv.wgt → TV-App für Apps2  │                  └───────────────────────────┘
│  /ping                        │
└──────────────────────────────┘
```

- **Gemeinsame Web-UI** (`www/`): ES5/HTML/CSS, läuft in Android-WebView und im alten Tizen-WebKit. Kein Framework, keine externen Schriften, keine CDN-Abhängigkeiten.
- **`www/js/core.js`**: YouTube-Music-Anfragen (WEB_REMIX, Client-Version und Visitor-Data frisch von `music.youtube.com`), Parser für Startseite/Charts/Neuerscheinungen/Suche (mit Filtern)/Sammlung/Mediathek-Feeds, Stream-Auswahl (AAC bevorzugt, Klangqualität wählbar), Player-Anfragen inkl. `visitor_id` sowie Vorschläge, Radio und Songtext (`next` → `browse` → `musicDescriptionShelfRenderer`).
- **`www/js/app.js`**: Oberfläche, Player, Warteschlange mit Werkzeugen und Verlauf, 28 Design-/Wiedergabe-Optionen, Equalizer/Normalisierung/Überblendung, Autoplay-Radio, „Privat hören“, Songtext-Sheet, „Auf TV“/Übernahme-Banner, Bildschirmschoner, Konto-Sheet, Mediathek, TV-Sheet, TV-Kopplung, Fokus-Navigation für die Fernbedienung.
- **`android/.../YtAuth.java`**: Anmeldung. Speichert Cookie und Kontoname nur lokal (`rdm_account`), erzeugt `SAPISIDHASH`-Header und hängt sie an Anfragen an `music.youtube.com` (auch im Proxy für den TV). Prüft den Login über `account/account_menu`.
- **`android/.../MusicServer.java`**: lokaler HTTP-Server. `/proxy` darf nur `music.youtube.com`, `www.youtube.com`, `youtubei.googleapis.com` (nur HTTPS); `/stream` nur `*.googlevideo.com` (nur HTTPS) und reicht `Range` durch. `/tvstate` nimmt den Player-Stand des Handys an (nur mit dem Zufallsschlüssel, höchstens 256 KB) und gibt ihn dem TV zurück. `/ping` meldet Version, Login-Status und Kontoname an den TV.
- **`android/.../MainActivity.java`**: WebView, Login-Fenster (ohne `; wv`-Kennung, Popups bleiben im Fenster), JS-Brücke (`http`, `connectTv`, `openHelper`, `downloadHelper`, `openTvSource`, `copy`, `setTheme`, `netType`, `loginStatus`, `loginStart`, `loginPaste`, `loginLogout`), Zurück-Taste, `roomdeckmusic://tv?code=…`.
- **`tv/config.xml`** + gemeinsame UI → `RoomDeck-Music-TV-1.2.0.wgt`; die WGT wird in die APK eingebettet und unter `/tv.wgt` ausgeliefert.

## Datenschutz

- Keine Werbe-IDs, keine Analyse, keine externen Schriften oder Skripte.
- Die Anmeldung ist freiwillig. Cookie und Kontoname liegen nur lokal auf dem Gerät und werden nur an `music.youtube.com` (und über den Handy-Proxy für den TV) gesendet. „Abmelden“ löscht beides.
- Einstellungen, Verlauf, ausgeschlossene Start-Reihen, Suchverlauf und TV-Kopplung bleiben lokal auf dem Gerät. „Privat hören“ stoppt das Speichern neuer Verlaufseinträge; „Zuletzt gesucht“ lässt sich in der Suche leeren.
- Der Player-Stand für „Auf TV“ (Titel, Position, Warteschlange) bleibt im Speicher des Handys und wird nur im lokalen WLAN an den TV gegeben.
- Ansichten/Suchen gehen direkt vom Gerät an YouTube Music (kein eigener Server dazwischen).
- Beim Koppeln wird einmalig `RDMUSIC <LAN-Adresse> <Schlüssel>` an das ntfy-Thema `rdm-tv-<code>` gesendet; der Schlüssel gilt nur, solange die Handy-App läuft.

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

Ergebnisse landen in `../dist/`: `RoomDeck-Music-1.2.0.apk` und `RoomDeck-Music-TV-1.2.0.wgt`.

Die APK ist mit demselben Schlüssel signiert wie RoomDeck (SHA-256 `1ac986fe…`). Baut GitHub Actions später eine neue Version, wird dafür ein eigener Schlüssel erzeugt – es sei denn, im Repository ist das Secret `MUSIC_KEYSTORE_BASE64` hinterlegt.

```bash
# Parser-Tests gegen echte YouTube-Music-Antworten (fixtures/*.json.gz)
node tests/test-core.js

# Oberflächen-Tests in Headless-Chromium (Playwright) mit Mock für YouTube Music,
# Proxy, Stream und ntfy; schreibt die Bilder nach docs/screens/
node tests/test-ui.js
```

Die Tests decken Parser (inkl. Vorschläge, Radio, Suche mit Filtern, Songtext), Player-Anfragen mit `visitorData`, Qualitätswahl, Mediathek-Feeds, Konto-Sheet, komplettes Handy-Bedienfließen inkl. JS-Brücken-Stub, alle 28 Einstellungsgruppen samt Persistenz und Zurücksetzen, „Kein Interesse“, „Privat hören“, Warteschlange mit Verschieben/„Als Nächstes“/Verlauf, Suche mit Vorschlägen/Filtern/Verlauf, Songtext-Sheet, „Auf TV“, TV-Sheet-Aktionen, TV-Kopplung, Übernahme-Banner, TV-Songtext, TV-Bildschirmschoner, Fokus-Navigation und TV-Player ab. Sie ersetzen keinen Test auf echter Hardware und keinen echten YouTube-Abruf.

## Projektstruktur

```
www/                  gemeinsame Web-UI (index.html, css/app.css, js/core.js, js/app.js)
android/              Android-Projekt (Manifest, Java, Ressourcen, Icons, eingebettete Assets)
tv/                   Tizen-Widget (config.xml, icon.png)
scripts/              build-tv-wgt.sh, build-apk.sh, make-icons.py
tests/                test-core.js, test-ui.js
fixtures/             echte YouTube-Music-Antworten (WEB_REMIX) als Testgrundlage (.json.gz)
docs/screens/         Screenshots aus den UI-Tests (Mock-Covertitel)
```

## Bedienung

- **Handy:** Tippen; Zurück-Taste schließt Player/Ebenen oder springt aus einer Sammlung zurück. Im Player öffnen die Knöpfe oben rechts Songtext (Textsymbol), „Auf TV“ (Bildschirm) und die Warteschlange.
- **TV-Fernbedienung:** Pfeiltasten bewegen den Fokus, **OK** aktiviert, **Zurück** schließt Player/Ebenen oder geht zur Startseite, **Play/Pause** schaltet die Wiedergabe. In Such- und Code-Feldern öffnet **OK** die Bildschirmtastatur, **Zurück** schließt sie. Auf dem Übernahme-Banner genügt **OK**, um die Handy-Session zu übernehmen. Im Songtext schließt **Zurück** nur den Text. Nach 45 Sekunden ohne Eingabe dimmt der Bildschirmschoner den TV; jede Taste weckt ihn.
