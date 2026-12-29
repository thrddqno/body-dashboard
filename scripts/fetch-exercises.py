#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Downloads the exercise list and drawings by RepDB, and recolors them for the app.

Run it before building the app or the website. The output is not committed: the licence allows it inside an app, but not
as a dataset in a public repository (see licenses/repdb.md). Without it, the app still works with fewer drawings.

    uv run scripts/fetch-exercises.py
"""

import hashlib
import io
import json
import sys
import urllib.request
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from os import cpu_count
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SOURCE = "https://raw.githubusercontent.com/sergei-argutin/exercise-dataset/15c0273dafab3c84e13dd879d48668c3ad950c68/"
LIST_SHA256 = "ad7c602fcc6bd4322b6228673c0fff5ad60b87f219352d44f9b92a763835948f"
IMAGES_SHA256 = "737fd00064c46c55a174ba3c7b2af3fb3393e9f0816ff0f04201a8caa64586e2"
OUT = Path(__file__).resolve().parent.parent / "frontend/public/exercises/repdb"
SIZE = 420
# Cutting these out went wrong when checked by eye, so they keep their background.
KEEP_BACKGROUND = {
    "banded-clamshell",
    "banded-standing-hip-adduction",
    "bicycle-crunch",
    "one-arm-kettlebell-bottoms-up-press",
    "straight-arm-pulldown",
    "wall-sit",
    "weighted-wall-crunch",
}

BEHIND = (30, 20, 12)


def download(path: str) -> bytes:
    # For checking the script again without downloading everything.
    if len(sys.argv) > 1:
        return (Path(sys.argv[1]) / Path(path).name).read_bytes()
    for attempt in range(3):
        try:
            with urllib.request.urlopen(SOURCE + path, timeout=30) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise
    raise AssertionError


def spread(mask: np.ndarray) -> np.ndarray:
    """The mask and the two pixels around it."""
    for _ in range(2):
        wider = mask.copy()
        wider[1:] |= mask[:-1]
        wider[:-1] |= mask[1:]
        wider[:, 1:] |= mask[:, :-1]
        wider[:, :-1] |= mask[:, 1:]
        mask = wider
    return mask


def label(mask: np.ndarray) -> np.ndarray:
    """Numbers the connected areas from 1, and the rest 0. Joins runs of pixels that touch between rows."""
    edges = np.diff(np.pad(mask.astype(np.int8), ((0, 0), (1, 1))), axis=1)
    rows, starts = np.nonzero(edges == 1)
    ends = np.nonzero(edges == -1)[1]
    parent = list(range(len(rows)))

    def root(run: int) -> int:
        while parent[run] != run:
            parent[run] = parent[parent[run]]
            run = parent[run]
        return run

    first = np.searchsorted(rows, np.arange(len(mask) + 1)).tolist()
    begin, end = starts.tolist(), ends.tolist()
    for row in range(1, len(mask)):
        above, here = first[row - 1], first[row]
        while above < first[row] and here < first[row + 1]:
            if begin[above] < end[here] and begin[here] < end[above]:
                parent[root(here)] = root(above)
            if end[above] < end[here]:
                above += 1
            else:
                here += 1
    numbers = np.array([root(run) + 1 for run in range(len(rows))], int)
    labels = np.zeros(mask.shape, int)
    labels[mask] = np.repeat(numbers, ends - starts)
    return labels


def large(mask: np.ndarray, least: int) -> np.ndarray:
    """The connected areas of more than `least` pixels."""
    labels = label(mask)
    sizes = np.bincount(labels.ravel())
    sizes[0] = 0
    return (sizes > least)[labels]


def floor_shadow(a: np.ndarray, background: np.ndarray, plain: np.ndarray, darkest: int) -> np.ndarray:
    """The shadow is the commonest bluish flat color low in the picture, darker than the background."""
    red, green, blue = a[..., 0], a[..., 1], a[..., 2]
    low = np.zeros(plain.shape, bool)
    low[int(len(a) * 0.55) :] = True
    bluish = (blue - red > 24) & (blue - red > 0.13 * blue) & (blue - red < 90) & (blue > green) & (green > red)
    found = low & ~plain & bluish & (green > darkest)
    if found.sum() <= 250:
        return np.zeros(plain.shape, bool)
    colors, counts = np.unique((a[found] // 8).astype(int), axis=0, return_counts=True)
    # Shadows are bluer than steel, so weigh by how blue the color is.
    shade = colors[(counts * np.maximum(colors[:, 2] - colors[:, 0] - 2, 0.1)).argmax()] * 8 + 4
    # Follow the background into the shadow through the soft edge between them. Dark outlines stop it at the steel.
    step = background - shade
    t = ((background - a) @ step) / (step @ step)
    soft = (np.abs(a - (background - t[..., None] * step)).max(2) < 16) & (t > -0.1) & (t < 1.25) & low
    labels = label(plain | soft)
    sizes = np.bincount(labels.ravel())
    touching = np.bincount(labels.ravel(), plain.ravel())
    chosen = (sizes > 120) & (touching > 40)
    chosen[0] = False
    return chosen[labels] & soft & (t > 0.3)


def recolor(rgb: np.ndarray) -> np.ndarray:
    """The blue outfit in the app's copper and brown."""
    most, least = rgb.max(2), rgb.min(2)
    saturation = (most - least) / np.maximum(most, 1)
    blue = (rgb[..., 2] >= most - 1) & (saturation > 0.42)
    value = (most / 255)[..., None]
    light = np.clip((value - 0.35) / 0.35, 0, 1)
    copper = np.array([196, 98, 62]) * np.clip(value / 0.87, 0, 1.25)
    brown = np.array([108, 72, 56]) * np.clip(value / 0.42, 0, 1.5)
    weight = np.clip((saturation - 0.42) / 0.15, 0, 1)[..., None]
    changed = (brown * (1 - light) + copper * light) * weight + rgb * (1 - weight)
    return np.where(blue[..., None], changed, rgb).clip(0, 255)


def cut_out(data: bytes, darkest: int) -> np.ndarray:
    a = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).astype(float)
    background = np.median(np.concatenate([a[:8].reshape(-1, 3), a[:, :8].reshape(-1, 3)]), 0)
    distance = np.abs(a - background).max(2)
    # Small background-colored patches are shading on the white shoes, not gaps.
    plain = large(distance < 13, 150)
    shadow = floor_shadow(a, background, plain, darkest)
    clear = plain | shadow
    alpha = np.ones(plain.shape)
    alpha[plain], alpha[shadow] = 0, 0.16
    rgb = a.copy()
    rgb[clear] = BEHIND
    # Take the background out of the soft outline.
    rim = spread(plain) & ~clear
    alpha[rim] = np.clip(distance[rim] / 110, 0.15, 1)
    share = alpha[rim][:, None]
    rgb[rim] = ((a[rim] - background * (1 - share)) / share).clip(0, 255)
    edge = spread(shadow) & ~clear & (a[..., 2] - a[..., 0] > 24) & (a[..., 1] > 170)
    rgb[edge], alpha[edge] = BEHIND, 0.1
    return np.dstack([recolor(rgb), alpha * 255]).astype("uint8")


def tile(data: bytes) -> Image.Image:
    a = np.asarray(Image.open(io.BytesIO(data)).convert("RGB")).astype(float)
    image = Image.fromarray(recolor(a).astype("uint8"))
    corners = Image.new("L", image.size)
    ImageDraw.Draw(corners).rounded_rectangle((0, 0, image.width - 1, image.height - 1), image.width // 10, 255)
    image.putalpha(corners)
    return image


def save(exercise: str, poses: dict[str, bytes]) -> None:
    if exercise in KEEP_BACKGROUND:
        images = {pose: tile(data) for pose, data in poses.items()}
    else:
        cut = {pose: cut_out(data, 125 if "leg-press" in exercise else 150) for pose, data in poses.items()}
        solid = np.any([pixels[..., 3] > 20 for pixels in cut.values()], axis=0)
        rows, columns = np.flatnonzero(solid.any(1)), np.flatnonzero(solid.any(0))
        # Both poses are cropped alike, so the figure stays in place when it moves.
        box = (columns[0], rows[0], columns[-1] + 1, rows[-1] + 1)
        images = {pose: Image.fromarray(pixels).crop(box) for pose, pixels in cut.items()}
    for pose, image in images.items():
        image.thumbnail((SIZE, SIZE))
        image.save(OUT / f"{exercise}-{pose}.webp", quality=80, method=4)


def main() -> None:
    raw = download("exercises.json")
    if hashlib.sha256(raw).hexdigest() != LIST_SHA256:
        sys.exit("The exercise list is not the expected version.")
    data = json.loads(raw)
    exercises = [item for item in (data if isinstance(data, list) else data["exercises"]) if item["category"] == "strength"]
    # An exercise with one picture shows it as the end position.
    poses = [
        {"start": paths["start"], "peak": paths["peak"]} if "start" in paths else {"peak": paths["main"]}
        for paths in (item["images"]["flat"] for item in exercises)
    ]
    paths = [path for item in poses for path in item.values()]
    with ThreadPoolExecutor(16) as pool:
        files = dict(zip(paths, pool.map(download, paths)))
    digest = hashlib.sha256()
    for path in sorted(files):
        digest.update(hashlib.sha256(files[path]).digest())
    if digest.hexdigest() != IMAGES_SHA256:
        sys.exit(f"The drawings are not the expected version: {digest.hexdigest()}")

    OUT.mkdir(parents=True, exist_ok=True)
    with ProcessPoolExecutor(max(1, (cpu_count() or 2) // 2)) as pool:
        for _ in pool.map(
            save,
            [item["id"] for item in exercises],
            [{pose: files[path] for pose, path in item.items()} for item in poses],
            chunksize=8,
        ):
            pass
    listed = [
        {
            "id": item["id"],
            "name": item["name_en"],
            "equipment": item.get("equipment"),
            "muscles": item["primary_muscles"],
            "helpers": item.get("secondary_muscles", []),
            "steps": item["instructions_en"],
            "moves": "start" in pose,
        }
        for item, pose in zip(exercises, poses)
    ]
    # Written last, so an interrupted run leaves no list that points to missing drawings.
    (OUT / "exercises.json").write_text(json.dumps(listed, ensure_ascii=False, separators=(",", ":")))
    print(f"{len(listed)} exercises, {sum(file.stat().st_size for file in OUT.iterdir()) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
