#!/usr/bin/env bash
# Builds the RoomDeck Music TV Tizen widget (.wgt): a plain ZIP with config.xml at its root.
# Since 1.5.0 the TV app is its own 10-foot interface (tv/index.html, tv/css/tv.css, tv/js/tv.js)
# and reuses only the shared YouTube-Music core (www/js/core.js) from the phone app.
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
cp tv/index.html "$STAGE/index.html"
cp tv/css/tv.css "$STAGE/css/tv.css"
cp tv/js/tv.js "$STAGE/js/tv.js"
# Shared YouTube-Music core (request builders, parsers, stream picker). ES5, no DOM access.
cp www/js/core.js "$STAGE/js/core.js"

DIST="${DIST:-$ROOT/../dist}"
mkdir -p "$DIST" "$ROOT/android/assets/tv"
WGT="$DIST/RoomDeck-Music-TV-$VERSION.wgt"
rm -f "$WGT"

python3 - "$STAGE" "$WGT" <<'PY'
import os, sys, zipfile
src, out = sys.argv[1], sys.argv[2]
required = ["config.xml", "index.html", "icon.png", "css/tv.css", "js/core.js", "js/tv.js"]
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
    if "js/tv.js" not in names:
        sys.exit("TV app script missing")
    css = z.read("css/tv.css").decode("utf-8")
    if "var(--" in css:
        sys.exit("TV css still uses CSS variables (unsupported on Tizen 3.0 / Chromium M47)")
    import re
    if re.search(r"backdrop-filter\s*:", css) or re.search(r"display\s*:\s*grid", css) or re.search(r"(^|[;{\s])gap\s*:", css):
        sys.exit("TV css uses unsupported features (backdrop-filter, grid or gap)")
    cfg = z.read("config.xml").decode("utf-8")
    if 'package="roomdeckmt"' not in cfg:
        sys.exit("config.xml package id changed unexpectedly")
    bad = z.testzip()
    if bad:
        sys.exit("Corrupt entry: " + bad)
    print("WGT entries: " + ", ".join(names))
PY

# Embed the WGT into the phone APK assets (served at /tv.wgt).
cp "$WGT" "$ROOT/android/assets/tv/RoomDeck-Music-TV.wgt"
echo "SHA-256: $(sha256sum "$WGT" | awk '{print $1}')"
ls -lh "$WGT"
