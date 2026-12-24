#!/usr/bin/env python3
"""Makes the RoomDeck Music glass icons (TV 512px + Android launcher densities) with Pillow.

    python3 scripts/make-icons.py
"""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
S = 512
SS = 2


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def gradient(size):
    w = h = size
    base = Image.new("RGB", (w, h), (8, 12, 34))
    px = base.load()
    top, bot = (30, 44, 122), (7, 10, 24)
    for y in range(h):
        for x in range(w):
            t = (x * 0.6 + y) / float(w * 0.6 + h - 1)
            px[x, y] = lerp(top, bot, t)
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for (cx, cy, rad, col) in [
        (0.16, 0.12, 0.62, (61, 91, 255, 215)),
        (0.90, 0.22, 0.56, (139, 70, 255, 190)),
        (0.52, 1.04, 0.58, (18, 201, 180, 150)),
    ]:
        gd.ellipse([(cx - rad) * w, (cy - rad) * h, (cx + rad) * w, (cy + rad) * h], fill=col)
    glow = glow.filter(ImageFilter.GaussianBlur(int(size * 0.11)))
    return Image.alpha_composite(base.convert("RGBA"), glow)


def artwork(round_icon=False):
    w = S * SS
    img = gradient(w)

    # frosted glass panel
    panel = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    pd = ImageDraw.Draw(panel)
    pad = int(w * 0.14)
    rad = int(w * 0.24)
    pd.rounded_rectangle([pad, pad, w - pad, w - pad], radius=rad,
                         fill=(255, 255, 255, 30), outline=(255, 255, 255, 140), width=max(2, int(w * 0.012)))
    pd.rounded_rectangle([pad + int(w * 0.04), pad + int(w * 0.04), w - pad - int(w * 0.04), pad + int(w * 0.21)],
                         radius=int(rad * 0.75), fill=(255, 255, 255, 30))
    img = Image.alpha_composite(img, panel)

    # music note (two heads + stems + beam) in mint
    note = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    nd = ImageDraw.Draw(note)
    mint = (156, 255, 214, 255)
    h1 = (0.36 * w, 0.675 * w)
    h2 = (0.655 * w, 0.63 * w)
    rx, ry = 0.086 * w, 0.064 * w
    sw = 0.04 * w
    x1 = h1[0] + rx * 0.72
    x2 = h2[0] + rx * 0.72
    t1, t2 = 0.335 * w, 0.285 * w
    nd.ellipse([h1[0] - rx, h1[1] - ry, h1[0] + rx, h1[1] + ry], fill=mint)
    nd.ellipse([h2[0] - rx, h2[1] - ry, h2[0] + rx, h2[1] + ry], fill=mint)
    nd.rectangle([x1 - sw / 2, t1, x1 + sw / 2, h1[1]], fill=mint)
    nd.rectangle([x2 - sw / 2, t2, x2 + sw / 2, h2[1]], fill=mint)
    nd.polygon([(x1 - sw / 2, t1), (x2 + sw / 2, t2), (x2 + sw / 2, t2 + 0.085 * w), (x1 - sw / 2, t1 + 0.085 * w)], fill=mint)

    shadow = Image.new("RGBA", (w, w), (0, 0, 0, 0))
    shadow.paste((3, 6, 20, 200), (0, int(w * 0.022)), note.split()[3])
    shadow = shadow.filter(ImageFilter.GaussianBlur(int(w * 0.02)))
    img = Image.alpha_composite(img, shadow)
    img = Image.alpha_composite(img, note)

    out = img.resize((S, S), Image.LANCZOS)
    if round_icon:
        mask = Image.new("L", (S * SS, S * SS), 0)
        ImageDraw.Draw(mask).ellipse([0, 0, S * SS - 1, S * SS - 1], fill=255)
        mask = mask.resize((S, S), Image.LANCZOS)
        res = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        res.paste(out, (0, 0), mask)
        return res
    return out


def main():
    tv_icon = os.path.join(ROOT, "tv", "icon.png")
    os.makedirs(os.path.dirname(tv_icon), exist_ok=True)
    square = artwork(False)
    square.convert("RGB").save(tv_icon, "PNG")
    print("wrote", os.path.relpath(tv_icon, ROOT))

    round_art = artwork(True)
    res = os.path.join(ROOT, "android", "src", "main", "res")
    for folder, px in [("mipmap-mdpi", 48), ("mipmap-hdpi", 72), ("mipmap-xhdpi", 96),
                       ("mipmap-xxhdpi", 144), ("mipmap-xxxhdpi", 192)]:
        d = os.path.join(res, folder)
        os.makedirs(d, exist_ok=True)
        square.resize((px, px), Image.LANCZOS).convert("RGB").save(os.path.join(d, "ic_launcher.png"), "PNG")
        round_art.resize((px, px), Image.LANCZOS).save(os.path.join(d, "ic_launcher_round.png"), "PNG")
        print("wrote", folder, px)


if __name__ == "__main__":
    main()
