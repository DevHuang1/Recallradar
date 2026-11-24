#!/usr/bin/env python3
"""Generate the local RecallRadar PWA icon set without remote assets."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "frontend" / "icons"
SCALE = 4
SIZE = 512 * SCALE
GREEN = (88, 204, 2, 255)
DARK_GREEN = (88, 167, 0, 255)
WHITE = (255, 255, 255, 255)
MINT = (215, 255, 184, 255)


def draw_icon(size: int, maskable: bool = False) -> Image.Image:
    image = Image.new("RGBA", (size, size), GREEN)
    draw = ImageDraw.Draw(image)

    # Soft bottom band keeps the icon readable against dark and light OS chrome.
    draw.rectangle((0, int(size * 0.82), size, size), fill=DARK_GREEN)

    center = size / 2
    scale = 0.74 if maskable else 1.0
    ring_outer = 138 * scale
    ring_inner = 84 * scale
    stroke = max(4, int(17 * scale))

    draw.ellipse(
        (center - ring_outer, center - ring_outer, center + ring_outer, center + ring_outer),
        outline=WHITE,
        width=stroke,
    )
    draw.ellipse(
        (center - ring_inner, center - ring_inner, center + ring_inner, center + ring_inner),
        outline=WHITE,
        width=stroke,
    )
    dot = 31 * scale
    draw.ellipse(
        (center - dot, center - dot, center + dot, center + dot),
        fill=MINT,
    )

    # Magnifier handle: a thick diagonal stroke with rounded caps.
    start = (center + 96 * scale, center + 96 * scale)
    end = (center + 172 * scale, center + 172 * scale)
    handle = max(5, int(30 * scale))
    draw.line((start, end), fill=WHITE, width=handle)
    cap = handle / 2
    for point in (start, end):
        draw.ellipse(
            (point[0] - cap, point[1] - cap, point[0] + cap, point[1] + cap),
            fill=WHITE,
        )

    # Small radar sweep mark in the middle, like a signal.
    draw.arc(
        (center - 52 * scale, center - 52 * scale, center + 52 * scale, center + 52 * scale),
        start=-50,
        end=35,
        fill=GREEN,
        width=max(3, int(9 * scale)),
    )
    return image


def save_png(image: Image.Image, path: Path, size: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.resize((size, size), Image.Resampling.LANCZOS).save(path, "PNG", optimize=True)


def main() -> None:
    ICON_DIR.mkdir(parents=True, exist_ok=True)
    base = draw_icon(SIZE, maskable=False)
    maskable = draw_icon(SIZE, maskable=True)
    save_png(base, ICON_DIR / "icon-512.png", 512)
    save_png(base, ICON_DIR / "icon-192.png", 192)
    save_png(maskable, ICON_DIR / "icon-maskable-512.png", 512)
    save_png(base, ICON_DIR / "apple-touch-icon.png", 180)
    save_png(base, ICON_DIR / "favicon-32.png", 32)
    print(f"Wrote PWA icons to {ICON_DIR}")


if __name__ == "__main__":
    main()
