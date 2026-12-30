#!/usr/bin/env python3
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size), (15, 76, 92))
    draw = ImageDraw.Draw(img)
    m = size * 0.12
    draw.rounded_rectangle((m, m, size - m, size - m), radius=size * 0.12, fill=(18, 98, 112))
    # Runway
    draw.rounded_rectangle(
        (size * 0.18, size * 0.42, size * 0.82, size * 0.58),
        radius=size * 0.03,
        fill=(226, 232, 228),
    )
    draw.line((size * 0.26, size * 0.5, size * 0.74, size * 0.5), fill=(15, 76, 92), width=max(2, size // 48))
    # Stand markers
    for i, color in enumerate(((34, 160, 90), (200, 60, 60), (210, 140, 40))):
        x = size * (0.28 + i * 0.18)
        y = size * 0.70
        r = size * 0.045
        draw.ellipse((x - r, y - r, x + r, y + r), fill=color)
    return img


def main() -> None:
    PUBLIC.mkdir(parents=True, exist_ok=True)
    make_icon(192).save(PUBLIC / "pwa-192x192.png", "PNG")
    make_icon(512).save(PUBLIC / "pwa-512x512.png", "PNG")
    make_icon(180).save(PUBLIC / "apple-touch-icon.png", "PNG")
    print("Wrote PWA icons")


if __name__ == "__main__":
    main()
