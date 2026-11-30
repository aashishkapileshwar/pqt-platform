#!/usr/bin/env python3
"""Draw the Pearl Energy app icons (PNG) for the installable app. No libraries needed.
Usage: python3 tools/make_icons.py      -> writes app/icons/*.png
The mark is a pearl: a white ring and centre on the brand blue, on the navy header colour."""
import math, pathlib, struct, zlib

NAVY, BLUE, WHITE = (11, 27, 51), (31, 91, 216), (255, 255, 255)
OUT = pathlib.Path(__file__).resolve().parent.parent / "app" / "icons"


def png(path, w, h, px):
    raw = b"".join(b"\x00" + bytes(px[y * w * 4:(y + 1) * w * 4]) for y in range(h))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def cover(d):  # analytic anti-aliasing: d is signed distance in pixels (negative inside)
    return max(0.0, min(1.0, 0.5 - d))


def draw(size, maskable):
    s = float(size)
    c = s / 2
    pad = 0.0 if maskable else s * 0.04            # full bleed for maskable icons
    corner = 0.0 if maskable else s * 0.22          # rounded square for the normal icon
    scale = 0.72 if maskable else 1.0               # keep the mark inside the maskable safe zone
    r_disc, r_ring, w_ring, r_dot = s * 0.34 * scale, s * 0.22 * scale, s * 0.05 * scale, s * 0.075 * scale
    px = bytearray(size * size * 4)
    for y in range(size):
        for x in range(size):
            fx, fy = x + 0.5, y + 0.5
            # background rounded square
            qx, qy = abs(fx - c) - (c - pad - corner), abs(fy - c) - (c - pad - corner)
            d_bg = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - corner
            a = cover(d_bg)
            if a <= 0:
                continue
            r = math.hypot(fx - c, fy - c)
            col = list(NAVY)
            for colour, alpha in ((BLUE, cover(r - r_disc)), (WHITE, cover(abs(r - r_ring) - w_ring / 2)), (WHITE, cover(r - r_dot))):
                col = [col[i] * (1 - alpha) + colour[i] * alpha for i in range(3)]
            i = (y * size + x) * 4
            px[i:i + 4] = bytes([round(col[0]), round(col[1]), round(col[2]), round(255 * a)])
    return px


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, size, mask in (("icon-192.png", 192, False), ("icon-512.png", 512, False), ("maskable-512.png", 512, True), ("apple-touch-icon.png", 180, True)):
        png(OUT / name, size, size, draw(size, mask))
        print("wrote", OUT / name)
