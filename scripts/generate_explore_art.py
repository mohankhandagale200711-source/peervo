"""Generate a seamless procedural lunar surface and a static WebGL fallback.

Requires NumPy and Pillow. Run from the repository root.
"""
from pathlib import Path
import math

import numpy as np
from PIL import Image, ImageFilter

WIDTH, HEIGHT = 2048, 1024
RNG = np.random.default_rng(47219)
LATTICE = RNG.random((64, 64, 64), dtype=np.float32)
ASSETS = Path(__file__).resolve().parents[1] / "client/src/assets"


def smoothstep(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def noise(x, y, z):
    xi, yi, zi = np.floor(x).astype(int), np.floor(y).astype(int), np.floor(z).astype(int)
    fx, fy, fz = x - xi, y - yi, z - zi
    fx, fy, fz = (v * v * (3 - 2 * v) for v in (fx, fy, fz))
    result = np.zeros_like(x, dtype=np.float32)
    for dx in range(2):
        for dy in range(2):
            for dz in range(2):
                weight = (fx if dx else 1 - fx) * (fy if dy else 1 - fy) * (fz if dz else 1 - fz)
                result += LATTICE[(xi + dx) % 64, (yi + dy) % 64, (zi + dz) % 64] * weight
    return result


def make_surface():
    lon = ((np.arange(WIDTH, dtype=np.float32) + .5) / WIDTH * 2 - 1) * np.pi
    lat = (.5 - (np.arange(HEIGHT, dtype=np.float32) + .5) / HEIGHT) * np.pi
    coslat = np.cos(lat)[:, None]
    x = coslat * np.cos(lon)[None, :]
    y = np.broadcast_to(np.sin(lat)[:, None], x.shape)
    z = coslat * np.sin(lon)[None, :]

    basin = .54 * noise(x * 2.2 + 11, y * 2.2 + 8, z * 2.2 + 4)
    basin += .27 * noise(x * 5.1 + 3, y * 5.1 + 7, z * 5.1 + 19)
    basin += .13 * noise(x * 11 + 9, y * 11 + 21, z * 11 + 6)
    basin += .06 * noise(x * 25 + 2, y * 25 + 13, z * 25 + 5)
    maria = smoothstep(.48, .59, basin)
    relief = np.zeros((HEIGHT, WIDTH), dtype=np.float32)
    detail = np.zeros_like(relief)
    for frequency, strength in [(18, .40), (39, .26), (83, .17), (177, .10), (367, .07)]:
        layer = noise(x * frequency + 17, y * frequency + 5, z * frequency + 29) - .5
        detail += layer * strength
        relief += layer * strength * (1 - .62 * maria)
    albedo = .72 - .34 * maria + .16 * detail + .10 * (basin - .5)
    height = .5 + .23 * relief - .07 * maria

    # Spherical craters use a local patch, wrapping across the longitude seam.
    for crater in range(2200):
        longitude = RNG.uniform(-np.pi, np.pi)
        latitude = np.arcsin(RNG.uniform(-1, 1))
        radius = np.exp(RNG.uniform(np.log(.006), np.log(.14)))
        age = RNG.uniform(.28, 1.0)
        has_rays = radius > .05 and age > .75 and crater % 19 == 0
        reach = radius * (3.6 if has_rays else 1.55)
        rows = np.flatnonzero(np.abs(lat - latitude) < reach)
        if not len(rows):
            continue
        lon_span = min(np.pi, reach / max(.015, np.cos(latitude) - reach * .4))
        if lon_span >= np.pi:
            cols = np.arange(WIDTH)
        else:
            center_col = (longitude / (2 * np.pi) + .5) * WIDTH
            span = int(lon_span / (2 * np.pi) * WIDTH) + 2
            cols = np.arange(int(center_col) - span, int(center_col) + span + 1) % WIDTH
        ix = np.ix_(rows, cols)
        preservation = 1 - .72 * maria[ix]
        local_lat = lat[rows, None]
        delta_lon = (lon[None, cols] - longitude + np.pi) % (2 * np.pi) - np.pi
        dot = np.sin(local_lat) * np.sin(latitude) + np.cos(local_lat) * np.cos(latitude) * np.cos(delta_lon)
        distance = np.sqrt(np.maximum(0, 2 - 2 * dot)) / radius
        rim = np.exp(-((distance - 1.0) / (.10 + .08 * (1 - age))) ** 2)
        bowl = 1 - smoothstep(.58, .98, distance)
        peak = np.exp(-(distance / .20) ** 2) if radius > .035 else 0
        height[ix] += age * preservation * (.20 * rim - .20 * bowl + .09 * peak)
        albedo[ix] += age * preservation * (.065 * rim - .035 * bowl + .035 * peak)
        if has_rays:
            angle = np.arctan2(local_lat - latitude, delta_lon * np.cos(latitude))
            rays = np.maximum(0, np.cos(angle * RNG.integers(13, 28) + crater)) ** 16
            ejecta = rays * np.exp(-np.maximum(0, distance - 1) * 1.5) * smoothstep(1, 1.2, distance)
            albedo[ix] += .05 * ejecta
            height[ix] += .015 * ejecta

    # RGB stores mineral tones. Alpha stores elevation for the live bump shader.
    albedo = np.clip(albedo, .24, .88)
    rgb = np.stack((albedo * .96, albedo * .985, albedo * 1.025), axis=-1)
    rgba = np.concatenate((np.clip(rgb, 0, 1), np.clip(height, .05, .95)[..., None]), axis=-1)
    return Image.fromarray(np.uint8(rgba * 255), "RGBA")


def rotation(x, y):
    cx, sx, cy, sy = math.cos(x), math.sin(x), math.cos(y), math.sin(y)
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    return ry @ rx


def make_fallback(surface):
    size = 900
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    x = (xx - size / 2) / (size * .405)
    y = (size / 2 - yy) / (size * .405)
    radius2 = x * x + y * y
    mask = radius2 < 1
    z = np.sqrt(np.maximum(0, 1 - radius2))
    view_normals = np.stack((x, y, z), axis=-1)
    local = view_normals @ rotation(.25, -.38)
    u = (np.arctan2(local[..., 2], local[..., 0]) / (2 * np.pi) + .5) % 1
    v = np.arcsin(np.clip(local[..., 1], -1, 1)) / np.pi + .5
    tex = np.asarray(surface)
    row = np.clip(((1 - v) * HEIGHT).astype(int), 0, HEIGHT - 1)
    col = (u * WIDTH).astype(int) % WIDTH
    sample = tex[row, col, :3] / 255
    du = (tex[row, (col + 1) % WIDTH, 3].astype(float) - tex[row, (col - 1) % WIDTH, 3]) / 255
    dv = (tex[np.maximum(0, row - 1), col, 3].astype(float) - tex[np.minimum(HEIGHT - 1, row + 1), col, 3]) / 255
    longitude, latitude = (u - .5) * 2 * np.pi, (v - .5) * np.pi
    tangent = np.stack((-np.sin(longitude), np.zeros_like(u), np.cos(longitude)), axis=-1)
    bitangent = np.stack((-np.sin(latitude) * np.cos(longitude), np.cos(latitude), -np.sin(latitude) * np.sin(longitude)), axis=-1)
    local_normal = local - tangent * (du * 3.5 / np.maximum(.18, np.cos(latitude)))[..., None] - bitangent * (dv * 3.5)[..., None]
    shaded_normal = local_normal @ rotation(.25, -.38).T
    shaded_normal /= np.linalg.norm(shaded_normal, axis=-1)[..., None]
    key = np.array([-.35, .45, 1.4])
    key /= np.linalg.norm(key)
    light = np.maximum(0, shaded_normal @ key)
    shade = .32 + .78 * light
    rim = np.maximum(0, 1 - z) ** 4
    color = sample * shade[..., None] + rim[..., None] * np.array([.045, .10, .16])
    rgba = np.concatenate((np.clip(color, 0, 1), mask[..., None].astype(float)), axis=-1)
    return Image.fromarray(np.uint8(rgba * 255), "RGBA").resize((720, 720), Image.Resampling.LANCZOS)


if __name__ == "__main__":
    ASSETS.mkdir(parents=True, exist_ok=True)
    surface = make_surface()
    surface.save(ASSETS / "moon-surface.png", optimize=True)
    make_fallback(surface).save(ASSETS / "explore-sculpture.png", optimize=True)
