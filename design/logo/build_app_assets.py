"""Renders the JustFit app and website images from the JF Bar symbol.

Writes SVG sources and PNGs into kit/app/:
  icon.png (1024)                 the Expo icon and the in-app logo: the mark on the brand ground
  android-icon-foreground.png     adaptive icon foreground, the mark inside the 66/108 safe zone
  android-icon-background.png     adaptive icon background, the brand ground
  android-icon-monochrome.png     themed-icon layer, the mark in white
  splash-icon.png (1024)          the splash mark, deep violet for the light splash ground
  favicon.png (48) and web-icon.png (512) for the coach website
  mipmap-*/ and drawable-*/       the same, at Android's densities, for the native build tree

Run from this folder:  python build_app_assets.py
Rendering uses the logo skill's render_png.py (headless Chrome here).
"""

import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SYMBOL = HERE / "kit" / "justfit-symbol.svg"
SMALL = HERE / "kit" / "justfit-symbol-small.svg"
OUT = HERE / "kit" / "app"
RENDER = Path.home() / ".claude" / "skills" / "logo-design" / "scripts" / "render_png.py"

GROUND = "#161226"
VIOLET = "#A78BFA"
DEEP = "#7351D3"


def body(path: Path, colour: str) -> str:
    text = path.read_text(encoding="utf-8")
    inner = text.split(">", 1)[1].rsplit("</svg>", 1)[0]
    inner = re.sub(r"<title>.*?</title>|<!--.*?-->", "", inner, flags=re.S).strip()
    return re.sub(r'fill="#[0-9A-Fa-f]{6}"', f'fill="{colour}"', inner)


def svg(mark: str, scale: float, ground: str | None = None, shape: str = "square") -> str:
    """The mark at `scale` of a 256 canvas, centred a hair above the middle, on an optional ground."""
    offset = 128 - 128 * scale
    lift = -4 * scale
    if ground is None:
        back = ""
    elif shape == "circle":
        back = f'<circle cx="128" cy="128" r="128" fill="{ground}"/>'
    elif shape == "rounded":
        back = f'<rect width="256" height="256" rx="48" fill="{ground}"/>'
    else:
        back = f'<rect width="256" height="256" fill="{ground}"/>'
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">'
        f'{back}<g transform="translate({offset:.2f} {offset + lift:.2f}) scale({scale})">{mark}</g></svg>\n'
    )


def render(svg_file: Path, size: int, out_name: str, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [sys.executable, "-I", str(RENDER), str(svg_file), "--out-dir", str(out_dir), "--size", str(size)],
        check=True,
        stdout=subprocess.DEVNULL,
    )
    (out_dir / f"{svg_file.stem}.png").replace(out_dir / out_name)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    full_violet = body(SYMBOL, VIOLET)
    small_violet = body(SMALL, VIOLET)
    sources = {
        "icon": svg(full_violet, 0.62, GROUND),
        "foreground": svg(full_violet, 0.56),
        "background": svg("", 1, GROUND),
        "monochrome": svg(body(SYMBOL, "#FFFFFF"), 0.56),
        "splash": svg(body(SYMBOL, DEEP), 0.6),
        "favicon": svg(small_violet, 0.74, GROUND, "rounded"),
        "legacy": svg(full_violet, 0.62, GROUND, "rounded"),
        "legacy-round": svg(full_violet, 0.58, GROUND, "circle"),
    }
    for name, markup in sources.items():
        (OUT / f"{name}.svg").write_text(markup, encoding="utf-8")

    src = lambda name: OUT / f"{name}.svg"  # noqa: E731
    render(src("icon"), 512, "web-icon.png", OUT)
    render(src("icon"), 1024, "icon.png", OUT)
    render(src("foreground"), 1024, "android-icon-foreground.png", OUT)
    render(src("background"), 1024, "android-icon-background.png", OUT)
    render(src("monochrome"), 432, "android-icon-monochrome.png", OUT)
    render(src("splash"), 1024, "splash-icon.png", OUT)
    render(src("favicon"), 48, "favicon.png", OUT)

    densities = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for density, factor in densities.items():
        mipmap = OUT / "res" / f"mipmap-{density}"
        render(src("legacy"), round(48 * factor), "ic_launcher.png", mipmap)
        render(src("legacy-round"), round(48 * factor), "ic_launcher_round.png", mipmap)
        render(src("foreground"), round(108 * factor), "ic_launcher_foreground.png", mipmap)
        render(src("background"), round(108 * factor), "ic_launcher_background.png", mipmap)
        render(src("monochrome"), round(108 * factor), "ic_launcher_monochrome.png", mipmap)
        render(src("splash"), round(288 * factor), "splashscreen_logo.png", OUT / "res" / f"drawable-{density}")
    print(f"wrote app images to {OUT.relative_to(HERE)}")


if __name__ == "__main__":
    main()
