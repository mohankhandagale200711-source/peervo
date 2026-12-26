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
    transform = rotation(0, math.degrees(-0.38), 0) @ rotation(math.degrees(0.44), 0, 0) @ rotation(0, 0, math.degrees(-0.26))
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
        width = 0.48 + 0.12 * math.sin(3 * t + 0.5)
        depth = 0.27 + 0.055 * math.cos(4 * t - 0.6)
        for j in range(sides):
            v = 2 * math.pi * j / sides
            points.append(transform @ (center(t) + width * math.cos(v) * a + depth * math.sin(v) * b))
            normals.append(transform @ (math.cos(v) / width * a + math.sin(v) / depth * b))
    points, normals = np.array(points), np.array(normals)
    grid = points.reshape(rings, sides, 3)
    tangent = np.roll(grid, -1, axis=0) - np.roll(grid, 1, axis=0)
    around = np.roll(grid, -1, axis=1) - np.roll(grid, 1, axis=1)
    surface_normals = np.cross(tangent, around).reshape(-1, 3)
    surface_normals *= np.where(np.sum(surface_normals * normals, axis=1) < 0, -1, 1)[:, None]
    normals = surface_normals / np.linalg.norm(surface_normals, axis=1)[:, None]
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
    ImageDraw.Draw(shadow).ellipse((width * .19, height * .88, width * .83, height * .95), fill=(105, 191, 255, 48))
    image.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(21)))
    draw = ImageDraw.Draw(image)
    softbox_direction = unit(np.array([-0.45, 0.8, 1.0]))
    glint_direction = unit(np.array([0.9, 0.35, 0.5]))
    faces = []
    for i in range(rings):
        for j in range(sides):
            indices = [i * sides + j, ((i + 1) % rings) * sides + j,
                       ((i + 1) % rings) * sides + (j + 1) % sides, i * sides + (j + 1) % sides]
            faces.append((points[indices, 2].mean(), indices))
    for _, indices in sorted(faces, key=lambda face: face[0]):
        n = unit(normals[indices].mean(axis=0))
        position = points[indices].mean(axis=0)
        view = unit(np.array([-position[0] * .035, -position[1] * .035, 1.0]))
        reflection = -view + 2 * float(n @ view) * n
        transmission = -0.74 * view + (0.74 * float(n @ view) - math.sqrt(max(0, 1 - .74 ** 2 * (1 - float(n @ view) ** 2)))) * n
        facing = np.clip(n @ view, 0, 1)
        fresnel = (1 - facing) ** 3.2
        band_position = (indices[0] % sides) / sides
        flow = math.sin(position[0] * 1.8 + position[1] * 2.1 + transmission[1] * 7)
        ripple = math.cos(transmission[0] * 9 - position[1] * 2.5 + math.sin(band_position * 2 * math.pi))
        tint = np.clip(.50 + .24 * transmission[1] + .16 * flow + .08 * ripple, 0, 1)
        color = (1 - tint) * np.array([.025, .16, .62]) + tint * np.array([.22, .78, 1.0])
        distance = (reflection[1] - .36) * 5
        smooth = np.clip((reflection[2] + .8) / 1.2, 0, 1)
        band = math.exp(-distance * distance) * smooth * smooth * (3 - 2 * smooth)
        thin_distance = (reflection[1] + .48 + .13 * flow) * 15
        thin_smooth = np.clip((reflection[2] + .7) / 1.2, 0, 1)
        thin = math.exp(-thin_distance * thin_distance) * thin_smooth ** 2 * (3 - 2 * thin_smooth)
        softbox = max(0, float(reflection @ softbox_direction)) ** 16
        glint = max(0, float(reflection @ glint_direction)) ** 42
        color += band * np.array([.20, .32, .35]) + softbox * np.array([.57, .62, .59]) + glint * np.array([.50, .67, .63])
        color += thin * np.array([.22, .40, .43])
        rim = np.clip((facing - .08) / .34, 0, 1)
        rim = (1 - rim ** 2 * (3 - 2 * rim)) * .48
        color = color * (1 - rim) + np.array([.05, .22, .72]) * rim
        color = color * (1 - fresnel * .40) + np.array([.53, .88, 1.0]) * fresnel * .40
        color += (1 - facing) ** 20 * np.array([.42, .39, .30])
        opacity = .68 + .31 * fresnel
        fill = tuple(int(v) for v in np.clip(color * 255, 0, 255)) + (int(opacity * 255),)
        polygon = [tuple(screen[k]) for k in indices]
        draw.polygon(polygon, fill=fill, outline=fill, width=2)
    output = Path(__file__).resolve().parents[1] / "client/src/assets/explore-sculpture.png"
    output.parent.mkdir(parents=True, exist_ok=True)
    image = image.crop((230, 30, 1270, 930))
    image.resize((832, 720), Image.Resampling.LANCZOS).save(output, optimize=True)


if __name__ == "__main__":
    main()
