# RoomDeck Music

**Musik aus YouTube Music im Apple-Music-Look – als Android-App fürs Handy, mit eigener TV-App für Samsung-Fernseher (Tizen), die direkt aus der Handy-App heraus auf den Fernseher kommt.**

Keine Werbung, kein Konto nötig, keine Tracker, kein Abo. Das Handy holt Musik und Streams über einen eingebauten lokalen Server und spielt sie auf dem Handy oder – im gleichen WLAN – auf dem Fernseher ab.

**Download:** [Releases](https://github.com/zzu6404-crypto/roomdeck-music/releases/latest) – `RoomDeck-Music-1.0.0.apk` (Handy) und `RoomDeck-Music-TV-1.0.0.wgt` (TV, steckt zusätzlich in der Handy-App).

| Handy | Fernseher |
| --- | --- |
| ![Start](docs/screens/phone-home.png) | ![TV-Start](docs/screens/tv-home.png) |
| ![Player](docs/screens/phone-player.png) | ![TV-Player](docs/screens/tv-player.png) |
| ![Design](docs/screens/phone-design.png) | ![TV koppeln](docs/screens/tv-pair.png) |

Weitere Bilder: [docs/screens](docs/screens) (Start, Entdecken, Suche, Mediathek, Sammlung, Warteschlange, TV-Installation, TV-Design u. a.)

## Was die App kann

- **Start** – persönliche Empfehlungen von YouTube Music (Stimmungen, Mixe, Charts) mit Begrüßung, Datum und optionaler Uhr.
- **Entdecken** – Charts, Neuerscheinungen, Stimmungen & Genres.
- **Suche** – Titel, Alben, Playlists, Künstler, Podcasts; Treffer direkt aus YouTube Music.
- **Sammlung** – Playlist/Album/Künstler öffnen, „Abspielen“ und „Zufall“.
- **Player** – Cover, Titel, Interpret, Fortschrittsbalken mit Spulen, Zurück/Weiter, Zufall, Wiederholen (Aus / Alle / Ein Titel), Warteschlange mit Springen und Entfernen.
- **Mediathek** – zuletzt gehörte Titel (lokal auf dem Gerät gespeichert).
- **Mini-Player** – läuft beim Stöbern weiter.
- **Design** – 8 Anpassungen, sofort und dauerhaft gespeichert:
  - Hintergrund: Aurora, Mitternacht, Rosé, Ozean, Glut, Graphit
  - Akzentfarbe: Mint, Blau, Rosa, Bernstein, Violett, Koralle
  - Glas-Stärke: Zart, Mittel, Kräftig
  - Ecken: Weich, Rund, Kantig
  - Schriftgröße: Klein, Normal, Groß
  - Cover-Größe im Player: Kompakt, Groß
  - Bewegung: An / Aus
  - Uhr auf dem Startbildschirm: An / Aus
- **Fernseher** (nur Handy-App) – TV koppeln und die TV-App per Apps2Samsung auf den Samsung-TV bringen.
- **TV-App** – 1920×1080-Oberfläche mit Fernbedienungssteuerung (Pfeile, OK, Zurück, Play/Pause), Warteschlange, Design und Suche.

## Installation

### 1. Handy-App

1. `RoomDeck-Music-1.0.0.apk` aus den Releases herunterladen und auf dem Android-Handy installieren (Installation aus unbekannten Quellen erlauben).
2. App öffnen – fertig. Die App braucht kein Konto.

### 2. TV-App auf den Samsung-TV (aus der Handy-App)

1. Am TV den **Entwicklermodus** einschalten: **Apps** öffnen, auf der Fernbedienung **1 · 2 · 3 · 4 · 5** drücken (bei älteren Modellen: Apps → Zahnrad → Entwicklermodus), Entwicklermodus auf **Ein** stellen, TV neu starten.
2. Auf dem Handy **RoomDeck Music** öffnen → oben auf **TV** tippen.
3. **Apps2Samsung** öffnen (oder über den Knopf in der App herunterladen und installieren).
4. In der App auf **„TV-App an Apps2Samsung senden“** tippen – Apps2Samsung öffnet sich mit der Adresse `http://<Handy-IP>:8787/tv.wgt`. Alternativ die Adresse kopieren und in Apps2Samsung unter **URL** einfügen.
5. In Apps2Samsung **Installieren** wählen und den Samsung-TV auswählen. Der TV muss im gleichen WLAN wie das Handy sein, und die Handy-App muss dabei geöffnet bleiben.

Die TV-App (`.wgt`) ist in der Handy-App eingebaut und wird von dort im WLAN ausgeliefert – es wird kein PC und kein USB-Kabel gebraucht.

### 3. TV mit dem Handy verbinden

1. **RoomDeck Music TV** auf dem Fernseher starten – der TV zeigt einen 6-stelligen Code.
2. Auf dem Handy **TV** antippen, den Code eingeben, **Verbinden**.
3. Nach wenigen Sekunden erscheint die Musik auf dem Fernseher. Der TV merkt sich das Handy.

## Grenzen – bitte ehrlich wissen

- **Echte Wiedergabe ist auf einem echten Gerät noch nicht geprüft.** Die Entwicklungsumgebung (Rechenzentrum) bekommt von YouTube beim Auflösen der Streams nur „Melde dich an, damit wir sehen, dass du kein Bot bist“ (`LOGIN_REQUIRED`). Die App versucht dann der Reihe nach andere Player-Clients (VISIONOS, ANDROID_VR, ANDROID_MUSIC, iOS). Ob das im Heimnetz ohne Anmeldung durchgeht, konnte hier nicht getestet werden. Falls YouTube auch dort eine Anmeldung verlangt, zeigt der Player eine klare Meldung – dann hilft in einer späteren Version ein Geräte-Login.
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
- **`www/js/core.js`**: YouTube-Music-Anfragen (WEB_REMIX, Client-Version und Visitor-Data frisch von `music.youtube.com`), Parser für Startseite/Charts/Neuerscheinungen/Suche/Sammlung, Stream-Auswahl (AAC bevorzugt) und Erzeugung der Player-Anfragen.
- **`www/js/app.js`**: Oberfläche, Player, Warteschlange, Design, TV-Sheet, TV-Kopplung, Fokus-Navigation für die Fernbedienung.
- **`android/.../MusicServer.java`**: lokaler HTTP-Server. `/proxy` darf nur `music.youtube.com`, `www.youtube.com`, `youtubei.googleapis.com` (nur HTTPS); `/stream` nur `*.googlevideo.com` (nur HTTPS) und reicht `Range` durch. Geschützt durch einen Zufallsschlüssel je App-Start.
- **`android/.../MainActivity.java`**: WebView, JS-Brücke (`http`, `connectTv`, `openHelper`, `downloadHelper`, `openTvSource`, `copy`, `setTheme`), Zurück-Taste, `roomdeckmusic://tv?code=…`.
- **`tv/config.xml`** + gemeinsame UI → `RoomDeck-Music-TV-1.0.0.wgt`; die WGT wird in die APK eingebettet und unter `/tv.wgt` ausgeliefert.

## Datenschutz

- Keine Anmeldung, kein Nutzerkonto, keine Werbe-IDs, keine Analyse, keine externen Schriften oder Skripte.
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

Ergebnisse landen in `../dist/`: `RoomDeck-Music-1.0.0.apk` und `RoomDeck-Music-TV-1.0.0.wgt`.

Die APK aus dem Release 1.0.0 ist mit demselben Schlüssel signiert wie RoomDeck (SHA-256 `1ac986fe…`). Baut GitHub Actions später eine neue Version, wird dafür ein eigener Schlüssel erzeugt – es sei denn, im Repository ist das Secret `MUSIC_KEYSTORE_BASE64` hinterlegt.

```bash
# Parser-Tests gegen echte YouTube-Music-Antworten (fixtures/*.json.gz)
node tests/test-core.js

# Oberflächen-Tests in Headless-Chromium (Playwright) mit Mock für YouTube Music,
# Proxy, Stream und ntfy; schreibt die Bilder nach docs/screens/
node tests/test-ui.js
```

Die Tests decken Parser, Stream-Auswahl, komplettes Handy-Bedienfließen inkl. JS-Brücken-Stub, Design-Persistenz, TV-Sheet-Aktionen, TV-Kopplung, Fokus-Navigation und TV-Player ab. Sie ersetzen keinen Test auf echter Hardware und keinen echten YouTube-Abruf.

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
