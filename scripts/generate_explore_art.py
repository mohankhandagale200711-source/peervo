"""Generate the transparent Explore sculpture. Requires numpy and Pillow."""
from pathlib import Path
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def unit(vector):
    return vector / np.linalg.norm(vector)


def center(t):
    return np.array([
        (2 + 0.78 * math.cos(3 * t)) * math.cos(2 * t),
        (2 + 0.78 * math.cos(3 * t)) * math.sin(2 * t),
        0.95 * math.sin(3 * t),
    ])


def rotation(x, y, z):
    x, y, z = map(math.radians, (x, y, z))
    rx = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    ry = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    rz = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return rz @ ry @ rx


def main():
    transform = rotation(25, -22, -15)
    rings, sides = 520, 80
    points, normals = [], []
    for i in range(rings):
        t = 2 * math.pi * i / rings
        tangent = unit(center(t + 0.001) - center(t - 0.001))
        normal = unit(np.cross(tangent, [0, 0, 1]))
        binormal = unit(np.cross(tangent, normal))
        twist = 2 * t + 0.35
        a = math.cos(twist) * normal + math.sin(twist) * binormal
        b = -math.sin(twist) * normal + math.cos(twist) * binormal
        for j in range(sides):
            v = 2 * math.pi * j / sides
            points.append(transform @ (center(t) + 0.49 * math.cos(v) * a + 0.23 * math.sin(v) * b))
            normals.append(unit(transform @ (math.cos(v) / 0.49 * a + math.sin(v) / 0.23 * b)))
    points, normals = np.array(points), np.array(normals)
    width, height = 1500, 940
    extent = np.ptp(points[:, :2], axis=0)
    scale = min(width * 0.87 / extent[0], height * 0.82 / extent[1])
    midpoint = (points[:, :2].min(axis=0) + points[:, :2].max(axis=0)) / 2
    screen = np.column_stack((
        width / 2 + (points[:, 0] - midpoint[0]) * scale,
        height / 2 - (points[:, 1] - midpoint[1]) * scale,
    ))
    image = Image.new("RGBA", (width, height))
    shadow = Image.new("RGBA", image.size)
    ImageDraw.Draw(shadow).ellipse((width * .19, height * .88, width * .83, height * .95), fill=(25, 65, 130, 48))
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(21)))
    draw = ImageDraw.Draw(image)
    key = unit(np.array([-0.55, 0.75, 1.0]))
    rim = unit(np.array([0.85, 0.25, 0.55]))
    half = unit(key + np.array([0, 0, 1]))
    half_rim = unit(rim + np.array([0, 0, 1]))
    faces = []
    for i in range(rings):
        for j in range(sides):
            indices = [i * sides + j, ((i + 1) % rings) * sides + j,
                       ((i + 1) % rings) * sides + (j + 1) % sides, i * sides + (j + 1) % sides]
            faces.append((points[indices, 2].mean(), indices))
    for _, indices in sorted(faces, key=lambda face: face[0]):
        n = unit(normals[indices].mean(axis=0))
        diffuse = max(0, float(n @ key))
        edge = max(0, float(n @ rim))
        spec = max(0, float(n @ half)) ** 24
        glint = max(0, float(n @ half_rim)) ** 35
        fresnel = (1 - abs(n[2])) ** 3
        base = np.array([26, 69, 169]) + diffuse * np.array([29, 79, 75])
        color = base + edge * np.array([8, 23, 18]) + spec * np.array([143, 146, 110])
        color = color + glint * np.array([76, 113, 99]) + fresnel * np.array([25, 55, 65])
        fill = tuple(int(v) for v in np.clip(color, 0, 255)) + (255,)
        polygon = [tuple(screen[k]) for k in indices]
        draw.polygon(polygon, fill=fill, outline=fill, width=2)
    output = Path(__file__).resolve().parents[1] / "client/src/assets/explore-sculpture.png"
    output.parent.mkdir(parents=True, exist_ok=True)
    image = image.crop((230, 30, 1270, 930))
    image.resize((832, 720), Image.Resampling.LANCZOS).save(output, optimize=True)


if __name__ == "__main__":
    main()
