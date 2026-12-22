"""Turns the lettering used in the artwork into outlines, so no SVG depends on an installed font.

uv run --with fonttools --with brotli --with uharfbuzz python3 brand/build/outlines.py
"""

import io
import json
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).parent
WORDMARK = "Suiteball"
PHRASES = ["There is a tool for that.", "Free trial", "CDP", "Start buying"]

font = TTFont(HERE.parent / "fonts" / "bagel-fat-one-latin-400-normal.woff2")
font.flavor = None
buffer = io.BytesIO()
font.save(buffer)
shaper = hb.Font(hb.Face(buffer.getvalue()))
glyphs = font.getGlyphSet()
glyph_order = font.getGlyphOrder()


def outline(text: str) -> tuple[list[str], int]:
    """One path per letter, kerned, y pointing down, and the total width."""
    run = hb.Buffer()
    run.add_str(text)
    run.guess_segment_properties()
    hb.shape(shaper, run)
    x = 0
    paths = []
    for info, position in zip(run.glyph_infos, run.glyph_positions):
        pen = SVGPathPen(glyphs, ntos=lambda value: str(round(value)))
        shift = (1, 0, 0, -1, x + position.x_offset, 0)
        glyphs[glyph_order[info.codepoint]].draw(TransformPen(pen, shift))
        paths.append(pen.getCommands())
        x += position.x_advance
    return paths, x


word, _ = outline(WORDMARK)
# The dot of the i is drawn as the ball, so only its stem stays.
word[2] = "M" + word[2].split("M")[2]

phrases = {}
for phrase in PHRASES:
    paths, width = outline(phrase)
    phrases[phrase] = {"d": "".join(paths), "width": width}

(HERE / "outlines.json").write_text(json.dumps({"word": word, "phrases": phrases}, indent=2) + "\n")
