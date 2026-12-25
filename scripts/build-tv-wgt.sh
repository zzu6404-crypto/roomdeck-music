#!/usr/bin/env bash
# Builds the RoomDeck Music TV Tizen widget (.wgt): a plain ZIP with config.xml at its root,
# assembled from the shared web UI (www/) + tv/config.xml + tv/icon.png.
# The phone app serves this file at http://<phone-ip>:<port>/tv.wgt so Apps2Samsung can install it.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="${TV_VERSION:-$(python3 -c "import re; m = re.search(r'<widget[^>]*?\\bversion=\"([^\"]+)\"', open('tv/config.xml').read()); print(m.group(1) if m else '')")}"
if [ -z "$VERSION" ]; then echo "Could not read version from tv/config.xml" >&2; exit 1; fi

if [ ! -f tv/icon.png ]; then python3 scripts/make-icons.py; fi

STAGE="$ROOT/build/tv"
rm -rf "$STAGE"
mkdir -p "$STAGE/css" "$STAGE/js"
cp tv/config.xml "$STAGE/config.xml"
cp tv/icon.png "$STAGE/icon.png"
# The TV build gets static CSS: 2017 Samsung TVs (Tizen 3.0 / Chromium M47, e.g. UE55M6399) have
# no CSS custom properties, while the phone WebView shares the themed app.css.
python3 scripts/tv-css.py www/css/app.css "$STAGE/css/app.css"
cp www/js/core.js "$STAGE/js/core.js"
cp www/js/app.js "$STAGE/js/app.js"
python3 - "$ROOT/www/index.html" "$STAGE/index.html" <<'PY'
import sys
src, out = sys.argv[1], sys.argv[2]
html = open(src, encoding="utf-8").read()
needle = '<script src="js/app.js"></script>'
if needle not in html:
    sys.exit("index.html: app.js script tag not found")
html = html.replace(needle, '<script>window.RD_TV = true;</script>\n' + needle)
open(out, "w", encoding="utf-8").write(html)
PY

DIST="${DIST:-$ROOT/../dist}"
mkdir -p "$DIST" "$ROOT/android/assets/tv"
WGT="$DIST/RoomDeck-Music-TV-$VERSION.wgt"
rm -f "$WGT"

python3 - "$STAGE" "$WGT" <<'PY'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
required = ["config.xml", "index.html", "icon.png", "css/app.css", "js/core.js", "js/app.js"]
for rel in required:
    if not os.path.isfile(os.path.join(src, rel)):
        sys.exit("Missing TV file: " + rel)
files = []
for base, dirs, names in os.walk(src):
    dirs[:] = sorted(d for d in dirs if not d.startswith("."))
    for n in sorted(names):
        if n.startswith("."):
            continue
        full = os.path.join(base, n)
        files.append((full, os.path.relpath(full, src).replace(os.sep, "/")))
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for full, rel in sorted(files, key=lambda p: p[1]):
        info = zipfile.ZipInfo(rel, (2026, 1, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        with open(full, "rb") as f:
            z.writestr(info, f.read())
with zipfile.ZipFile(out) as z:
    names = z.namelist()
    assert "config.xml" in names and "index.html" in names, "config.xml must sit at the ZIP root"
    if "RD_TV = true" not in z.read("index.html").decode("utf-8"):
        sys.exit("TV flag missing in index.html")
    if "var(--" in z.read("css/app.css").decode("utf-8"):
        sys.exit("TV css still uses CSS variables (unsupported on Tizen 3.0 / Chromium M47)")
    bad = z.testzip()
    if bad:
        sys.exit("Corrupt entry: " + bad)
    print("WGT entries: " + ", ".join(names))
PY

# Embed the WGT into the phone APK assets (served at /tv.wgt).
cp "$WGT" "$ROOT/android/assets/tv/RoomDeck-Music-TV.wgt"
echo "SHA-256: $(sha256sum "$WGT" | awk '{print $1}')"
ls -lh "$WGT"
