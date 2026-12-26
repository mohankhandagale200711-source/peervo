"""Regenerate the maskable PNG icons from public/favicon.svg. Requires Pillow."""

import re
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image, ImageColor, ImageDraw

PUBLIC = Path(__file__).resolve().parents[1] / "public"
NS = {"svg": "http://www.w3.org/2000/svg"}
ROOT = ET.parse(PUBLIC / "favicon.svg").getroot()


def contours(path):
    """Read the absolute M, L, H, V, C and Z commands used by the mark."""
    tokens = iter(re.findall(r"[A-Za-z]|[-+]?(?:\d*\.\d+|\d+)", path))
    result, points = [], []
    x = y = 0.0
    for command in tokens:
        if command in ("M", "L"):
            if command == "M" and points:
                result.append(points)
                points = []
            x, y = float(next(tokens)), float(next(tokens))
            points.append((x, y))
        elif command == "H":
            x = float(next(tokens))
            points.append((x, y))
        elif command == "V":
            y = float(next(tokens))
            points.append((x, y))
        elif command == "C":
            x1, y1, x2, y2, x3, y3 = (float(next(tokens)) for _ in range(6))
            for step in range(1, 33):
                t = step / 32
                u = 1 - t
                points.append((u**3 * x + 3*u*u*t*x1 + 3*u*t*t*x2 + t**3*x3,
                               u**3 * y + 3*u*u*t*y1 + 3*u*t*t*y2 + t**3*y3))
            x, y = x3, y3
        elif command == "Z":
            if points:
                result.append(points)
                points = []
        else:
            raise ValueError(f"Unsupported SVG command: {command}")
    if points:
        result.append(points)
    return result


def gradient(name, size):
    node = ROOT.find(f".//svg:linearGradient[@id='{name}']", NS)
    x1, y1, x2, y2 = (float(node.attrib[k]) for k in ("x1", "y1", "x2", "y2"))
    colors = [ImageColor.getrgb(stop.attrib["stop-color"]) for stop in node]
    dx, dy = x2 - x1, y2 - y1
    pixels = []
    for y in range(128):
        for x in range(128):
            t = max(0, min(1, (((x + .5) / 2 - x1) * dx + ((y + .5) / 2 - y1) * dy) / (dx*dx + dy*dy)))
            pixels.append(tuple(round(a + (b - a) * t) for a, b in zip(*colors)))
    image = Image.new("RGB", (128, 128))
    image.putdata(pixels)
    return image.resize((size, size), Image.Resampling.BILINEAR)


def render(size):
    scale = size / 64
    image = gradient("base", size)
    for path in ROOT.findall("svg:path", NS):
        mask = Image.new("L", (size, size))
        draw = ImageDraw.Draw(mask)
        for index, contour in enumerate(contours(path.attrib["d"])):
            draw.polygon([(x * scale, y * scale) for x, y in contour], fill=255 if index == 0 else 0)
        fill = gradient("fold", size) if path.attrib["fill"] == "url(#fold)" else Image.new("RGB", (size, size), path.attrib["fill"])
        image.paste(fill, mask=mask)
    return image


for dimension in (180, 192, 512):
    icon = render(dimension * 4).resize((dimension, dimension), Image.Resampling.LANCZOS)
    icon.save(PUBLIC / f"icon-{dimension}.png", optimize=True)
