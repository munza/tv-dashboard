# Draws the app icons (an amber clock on graphite) as PNGs, no dependencies.
#   python3 scripts/icons.py
import math, struct, zlib
from pathlib import Path

BG, FG = (0x12, 0x13, 0x14), (0xE6, 0xC5, 0x8F)

def pixel(x, y, n):
    c = (n - 1) / 2
    dx, dy = x - c, y - c
    r = math.hypot(dx, dy)
    ring_r, ring_w = n * 0.34, max(2.0, n * 0.05)
    a = max(0.0, 1 - abs(r - ring_r) / (ring_w / 2)) if abs(r - ring_r) < ring_w / 2 + 1 else 0
    # Hands: to 12 o'clock and to 3 o'clock.
    w = max(1.5, n * 0.04)
    if -n * 0.24 <= dy <= 0 and abs(dx) <= w / 2: a = 1
    if 0 <= dx <= n * 0.17 and abs(dy) <= w / 2: a = 1
    a = min(1.0, a)
    return tuple(round(BG[i] + (FG[i] - BG[i]) * a) for i in range(3))

def png(n, path):
    raw = b"".join(b"\0" + b"".join(bytes(pixel(x, y, n)) for x in range(n)) for y in range(n))
    chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    Path(path).write_bytes(data)

root = Path(__file__).resolve().parent.parent / "tv-app"
png(80, root / "icon.png")
png(130, root / "largeIcon.png")
