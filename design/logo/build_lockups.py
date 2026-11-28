"""Builds the JustFit lockups: the JF Bar symbol beside, and above, the wordmark set in the app's
own Rubik Bold, converted to outlines so no file depends on the font being installed.

Run from this folder:  python build_lockups.py
Needs fontTools (pip install --user fonttools). Rubik is under the SIL Open Font License, which
allows its use in a logo.
"""

import re
import site
import sys
from pathlib import Path

sys.path.append(site.getusersitepackages())
from fontTools.pens.svgPathPen import SVGPathPen  # noqa: E402
from fontTools.pens.transformPen import TransformPen  # noqa: E402
from fontTools.ttLib import TTFont  # noqa: E402

HERE = Path(__file__).resolve().parent
FONT = HERE.parents[1] / "apps" / "mobile" / "assets" / "fonts" / "Rubik-Bold.ttf"
SYMBOL = HERE / "kit" / "justfit-symbol.svg"
OUT = HERE / "kit"

WORD = "JustFit"
CAP_HEIGHT = 84  # px, against a 256 px symbol: the word sits under the mark, not over it
TRACKING = 4  # px between letters, a touch open at this weight

# Colour pairs: (symbol, word) for each background the lockup sits on.
THEMES = {
    "dark": ("#A78BFA", "#EEEAFB"),  # on the app's violet-black ground
    "light": ("#7351D3", "#241C3D"),  # on white and the light theme
    "black": ("#000000", "#000000"),  # one colour
}


def word_path() -> tuple[str, float, float]:
    """The wordmark as one path at the origin, its width and its cap height in px."""
    font = TTFont(FONT)
    glyphs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font["head"].unitsPerEm
    cap = getattr(font["OS/2"], "sCapHeight", 0) or int(upm * 0.7)
    scale = CAP_HEIGHT / cap
    pen = SVGPathPen(glyphs)
    x = 0.0
    for char in WORD:
        name = cmap[ord(char)]
        # Font units are y-up; SVG is y-down, with the baseline at the cap height.
        TransformPen_ = TransformPen(pen, (scale, 0, 0, -scale, x, CAP_HEIGHT))
        glyphs[name].draw(TransformPen_)
        x += glyphs[name].width * scale + TRACKING
    return pen.getCommands(), x - TRACKING, CAP_HEIGHT


def symbol_body() -> str:
    """The symbol's drawing without its <svg> wrapper or title."""
    text = SYMBOL.read_text(encoding="utf-8")
    inner = text.split(">", 1)[1].rsplit("</svg>", 1)[0]
    inner = re.sub(r"<title>.*?</title>", "", inner)
    return re.sub(r"<!--.*?-->", "", inner, flags=re.S).strip()


def recolour(markup: str, colour: str) -> str:
    return re.sub(r'fill="#[0-9A-Fa-f]{6}"', f'fill="{colour}"', markup)


def main() -> None:
    word, width, cap = word_path()
    body = symbol_body()
    for theme, (mark, ink) in THEMES.items():
        # Horizontal: symbol, then the word, its cap height centred on the symbol's optical middle.
        gap = 32
        total = 256 + gap + width
        top = 128 - cap / 2 + 6
        horizontal = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {total:.0f} 256">\n'
            f"  <title>JustFit</title>\n"
            f"  {recolour(body, mark)}\n"
            f'  <path fill="{ink}" transform="translate({256 + gap} {top:.1f})" d="{word}"/>\n'
            f"</svg>\n"
        )
        (OUT / f"justfit-horizontal-{theme}.svg").write_text(horizontal, encoding="utf-8")

        # Stacked: symbol above, the word centred under it.
        height = 256 + 24 + cap
        span = max(256, width)
        stacked = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {span:.0f} {height:.0f}">\n'
            f"  <title>JustFit</title>\n"
            f'  <g transform="translate({(span - 256) / 2:.1f} 0)">{recolour(body, mark)}</g>\n'
            f'  <path fill="{ink}" transform="translate({(span - width) / 2:.1f} {256 + 24})" d="{word}"/>\n'
            f"</svg>\n"
        )
        (OUT / f"justfit-stacked-{theme}.svg").write_text(stacked, encoding="utf-8")
    print(f"wordmark {width:.0f}x{cap:.0f}px; wrote 6 lockups to {OUT.name}/")


if __name__ == "__main__":
    main()
