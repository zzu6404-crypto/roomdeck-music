# RoomDeck Music

**Musik aus YouTube Music im Apple-Music-Look – als Android-App fürs Handy, mit eigener TV-App für Samsung-Fernseher (Tizen), die direkt aus der Handy-App heraus auf den Fernseher kommt.**

Keine Werbung, keine Tracker, kein Abo. Auf Wunsch meldest du dich mit deinem YouTube-Music-Konto an und siehst dann deine gelikten Titel, Playlists, Alben und Interpreten. Das Handy holt Musik und Streams über einen eingebauten lokalen Server und spielt sie auf dem Handy oder – im gleichen WLAN – auf dem Fernseher ab.

**Download:** [Releases](https://github.com/zzu6404-crypto/roomdeck-music/releases/latest) – `RoomDeck-Music-1.1.0.apk` (Handy) und `RoomDeck-Music-TV-1.1.0.wgt` (TV, steckt zusätzlich in der Handy-App).

| Handy | Fernseher |
| --- | --- |
| ![Start](docs/screens/phone-home.png) | ![TV-Start](docs/screens/tv-home.png) |
| ![Player](docs/screens/phone-player.png) | ![TV-Player](docs/screens/tv-player.png) |
| ![Design & Einstellungen](docs/screens/phone-design.png) | ![TV-Mediathek](docs/screens/tv-library.png) |
| ![Konto](docs/screens/phone-account.png) | ![TV-Konto](docs/screens/tv-account.png) |

Weitere Bilder: [docs/screens](docs/screens) – u. a. Hell-Theme (`phone-home-light.png`), Rosé-Theme (`phone-home-rose.png`), Mediathek ohne Anmeldung (`phone-library-login.png`).

## Was neu ist in 1.1.0

- **Wiedergabe repariert:** Die App holt sich jetzt pro Player-Client eine frische `visitorData` von YouTube und nutzt die aktuellen Clients `VISIONOS 1.04`, `VISIONOS 1.02`, `IOS_PRODUCER 0.147.945` (Notnagel `ANDROID_VR`). Die alten Clients lieferten keine direkten Audio-URLs mehr – daher kam vorher „Nicht abspielbar: YouTube liefert keine direkte Audio-URL“.
- **Anmeldung mit YouTube Music:** Google-Login im App-Fenster (oder Cookie einfügen, falls Google den Login blockiert). Danach: gelikte Titel, Playlists, Alben und Interpreten in der Mediathek; Begrüßung mit Kontoname. Die TV-App nutzt die Anmeldung des Handys automatisch mit.
- **21 Einstellungsgruppen in 7 Abschnitten** statt 8 (siehe unten) – von OLED-Schwarz und Hell-Theme über Schriftart, Cover-Form und Player-Hintergrund bis Klangqualität, Geschwindigkeit und Sleep-Timer.

## Was die App kann

- **Konto** (oben auf das Personen-Symbol tippen) – „Mit YouTube Music anmelden“ öffnet die Google-Anmeldeseite in einem Fenster der App. Alternativ „Cookie einfügen“ (Cookie-Header oder JSON mit `Cookie`, z. B. aus einem Browser-Export). Abmelden löscht die Zugangsdaten wieder vom Gerät.
- **Start** – persönliche Empfehlungen von YouTube Music (Stimmungen, Mixe, Charts) mit Begrüßung, Datum und optionaler Uhr; angemeldet mit deinem Kontonamen.
- **Entdecken** – Charts, Neuerscheinungen, Stimmungen & Genres.
- **Suche** – Titel, Alben, Playlists, Künstler, Podcasts; Treffer direkt aus YouTube Music.
- **Sammlung** – Playlist/Album/Künstler öffnen, „Abspielen“ und „Zufall“.
- **Mediathek** – angemeldet: Gelikte Titel, Playlists, Alben, Interpreten aus deinem YouTube-Music-Konto; dazu die zuletzt gehörten Titel (lokal gespeichert). Ohne Anmeldung: nur der lokale Verlauf plus Hinweis zur Anmeldung.
- **Player** – Cover, Titel, Interpret, Fortschrittsbalken mit Spulen, Zurück/Weiter, Zufall, Wiederholen (Aus / Alle / Ein Titel), Warteschlange mit Springen und Entfernen, Cover-Schein.
- **Mini-Player** – läuft beim Stöbern weiter.
- **Design & Einstellungen** – 21 Gruppen, alles sofort angewendet und dauerhaft gespeichert (Sleep-Timer gilt nur bis zum Neustart):
  - **Farben & Hintergrund:** Hintergrund (Aurora, Mitternacht, Rosé, Ozean, Glut, Graphit, OLED-Schwarz, Hell) · Akzentfarbe (Mint, Blau, Rosa, Bernstein, Violett, Koralle, Cyan, Limette, Orange, Weiß) · Glas-Stärke (Aus, Zart, Mittel, Kräftig)
  - **Schrift & Form:** Schriftart (Sans, Rund, Serif, Mono) · Schriftgröße (Klein, Normal, Groß, Sehr groß) · Ecken (Weich, Rund, Sehr rund, Kantig) · Abstände (Kompakt, Normal, Luftig)
  - **Karten & Cover:** Kartengröße (Klein, Mittel, Groß) · Cover-Größe im Player (Kompakt, Groß, Sehr groß) · Cover-Form (Abgerundet, Kreis, Eckig) · Cover-Schein (Aus, Zart, Mittel, Stark)
  - **Player:** Player-Hintergrund (Cover verschwommen, Farbverlauf, Schlicht) · Fortschrittsbalken (Dünn, Normal, Dick) · Equalizer-Balken im Mini-Player (An/Aus)
  - **Startseite:** Begrüßung (An/Aus) · Uhr (An/Aus) · Untertitel (An/Aus)
  - **Bewegung:** Animationen (An/Aus)
  - **Wiedergabe:** Klangqualität (Hoch 256 kbit/s, Ausgewogen 128 kbit/s, Sparsam 64 kbit/s) · Geschwindigkeit (0,75×, Normal, 1,25×, 1,5×) · Sleep-Timer (Aus, 15, 30, 60 Minuten)
  - **Alles zurücksetzen** stellt die Standardwerte wieder her.
- **Fernseher** (nur Handy-App) – TV koppeln und die TV-App per Apps2Samsung auf den Samsung-TV bringen.
- **TV-App** – 1920×1080-Oberfläche mit Fernbedienungssteuerung (Pfeile, OK, Zurück, Play/Pause), Warteschlange, Design, Konto-Status, Mediathek (inkl. angemeldeter Feeds) und Suche.

## Installation

### 1. Handy-App

1. `RoomDeck-Music-1.1.0.apk` aus den Releases herunterladen und auf dem Android-Handy installieren (Installation aus unbekannten Quellen erlauben).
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

## Grenzen – bitte ehrlich wissen

- **Wiedergabe auf dem Handy noch nicht bestätigt.** Der neue Ablauf (frische `visitorData` über `/youtubei/v1/visitor_id`, dann Player-Anfrage mit `visitorData` und `X-Goog-Visitor-Id` an `VISIONOS 1.04` / `1.02` / `IOS_PRODUCER`) lieferte im Live-Test aus der Entwicklungsumgebung direkte AAC-Stream-URLs, und ein Testvideo ließ sich per Range-Anfrage byteweise laden. Bei Musiktiteln (auch „Snowman“) schaltete YouTube die Rechenzentrums-IP der Entwicklungsumgebung danach mit „Melde dich an, damit wir sehen, dass du kein Bot bist“ ab. Ob dein Handy im Heimnetz jeden Titel ohne Anmeldung abspielt, ist deshalb offen – bitte nach dem Update ausprobieren. Klappt ein Titel nicht, hilft dort die Anmeldung.
- **Anmeldung nicht auf echtem Gerät getestet:** Es gab hier kein Android-Handy mit Google-Konto. Der Login-Flow (WebView-Fenster → Cookies → Prüfung über `account_menu` mit `SAPISIDHASH`) und der Cookie-Fallback sind im Code und mit Tests gegen Attrappen geprüft, nicht gegen ein echtes Google-Konto. Google blockiert Anmeldungen in eingebetteten Browsern teilweise – dafür ist „Cookie einfügen“ gedacht. Kinderkonten mit Elternaufsicht werden nicht unterstützt.
- **Kein Test auf echtem Handy/Fernseher:** WebView-Ton, Fernbedienung auf Tizen, die Kopplung über ntfy und die Installation über Apps2Samsung sind hier nur mit Mocks (Headless-Chromium, lokale Server) geprüft. Die App ist mit derselben Signatur wie RoomDeck gebaut, damit sie sich wie gewohnt installieren lässt.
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
│  /proxy  → YouTube Music API │                  │  ntfy-Poll nur beim       │
│  /stream → Audio (Range)     │                  │  Koppeln                  │
│  /tv.wgt → TV-App für Apps2  │                  └───────────────────────────┘
│  /ping                        │
└──────────────────────────────┘
```

- **Gemeinsame Web-UI** (`www/`): ES5/HTML/CSS, läuft in Android-WebView und im alten Tizen-WebKit. Kein Framework, keine externen Schriften, keine CDN-Abhängigkeiten.
- **`www/js/core.js`**: YouTube-Music-Anfragen (WEB_REMIX, Client-Version und Visitor-Data frisch von `music.youtube.com`), Parser für Startseite/Charts/Neuerscheinungen/Suche/Sammlung, Mediathek-Feeds (gelikte Titel, Playlists, Alben, Interpreten), Stream-Auswahl (AAC bevorzugt, Klangqualität wählbar) und Erzeugung der Player-Anfragen inkl. `visitor_id`-Anfrage.
- **`www/js/app.js`**: Oberfläche, Player, Warteschlange, 21 Design-/Wiedergabe-Optionen, Konto-Sheet, Mediathek, TV-Sheet, TV-Kopplung, Fokus-Navigation für die Fernbedienung.
- **`android/.../YtAuth.java`**: Anmeldung. Speichert Cookie und Kontoname nur lokal (`rdm_account`), erzeugt `SAPISIDHASH`-Header und hängt sie an Anfragen an `music.youtube.com` (auch im Proxy für den TV). Prüft den Login über `account/account_menu`.
- **`android/.../MusicServer.java`**: lokaler HTTP-Server. `/proxy` darf nur `music.youtube.com`, `www.youtube.com`, `youtubei.googleapis.com` (nur HTTPS); `/stream` nur `*.googlevideo.com` (nur HTTPS) und reicht `Range` durch. Geschützt durch einen Zufallsschlüssel je App-Start. `/ping` meldet Version, Login-Status und Kontoname an den TV.
- **`android/.../MainActivity.java`**: WebView, Login-Fenster (ohne `; wv`-Kennung, Popups bleiben im Fenster), JS-Brücke (`http`, `connectTv`, `openHelper`, `downloadHelper`, `openTvSource`, `copy`, `setTheme`, `loginStatus`, `loginStart`, `loginPaste`, `loginLogout`), Zurück-Taste, `roomdeckmusic://tv?code=…`.
- **`tv/config.xml`** + gemeinsame UI → `RoomDeck-Music-TV-1.1.0.wgt`; die WGT wird in die APK eingebettet und unter `/tv.wgt` ausgeliefert.

## Datenschutz

- Keine Werbe-IDs, keine Analyse, keine externen Schriften oder Skripte.
- Die Anmeldung ist freiwillig. Cookie und Kontoname liegen nur lokal auf dem Gerät und werden nur an `music.youtube.com` (und über den Handy-Proxy für den TV) gesendet. „Abmelden“ löscht beides.
- Einstellungen, Verlauf und TV-Kopplung bleiben lokal auf dem Gerät.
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

Ergebnisse landen in `../dist/`: `RoomDeck-Music-1.1.0.apk` und `RoomDeck-Music-TV-1.1.0.wgt`.

Die APK ist mit demselben Schlüssel signiert wie RoomDeck (SHA-256 `1ac986fe…`). Baut GitHub Actions später eine neue Version, wird dafür ein eigener Schlüssel erzeugt – es sei denn, im Repository ist das Secret `MUSIC_KEYSTORE_BASE64` hinterlegt.

```bash
# Parser-Tests gegen echte YouTube-Music-Antworten (fixtures/*.json.gz)
node tests/test-core.js

# Oberflächen-Tests in Headless-Chromium (Playwright) mit Mock für YouTube Music,
# Proxy, Stream und ntfy; schreibt die Bilder nach docs/screens/
node tests/test-ui.js
```

Die Tests decken Parser, Player-Anfragen mit `visitorData`, Qualitätswahl, Mediathek-Feeds, Konto-Sheet, komplettes Handy-Bedienfließen inkl. JS-Brücken-Stub, alle 21 Einstellungsgruppen samt Persistenz und Zurücksetzen, TV-Sheet-Aktionen, TV-Kopplung, Fokus-Navigation und TV-Player ab. Sie ersetzen keinen Test auf echter Hardware und keinen echten YouTube-Abruf.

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

- **Handy:** Tippen; Zurück-Taste schließt Player/Ebenen oder springt aus einer Sammlung zurück.
- **TV-Fernbedienung:** Pfeiltasten bewegen den Fokus, **OK** aktiviert, **Zurück** schließt Player/Ebenen oder geht zur Startseite, **Play/Pause** schaltet die Wiedergabe. In Such- und Code-Feldern öffnet **OK** die Bildschirmtastatur, **Zurück** schließt sie.
