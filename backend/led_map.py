"""Load the three-dimensional positions in physical strand order."""

import json
import math
import os
from pathlib import Path

PIXEL_COUNT = int(os.environ.get("TREE_PIXEL_COUNT", 1000))
if not 1 <= PIXEL_COUNT <= 1000:
    raise ValueError("TREE_PIXEL_COUNT must be between 1 and 1000.")
ROOT = Path(__file__).resolve().parent


def positions_path():
    configured = os.environ.get("TREE_LED_POSITIONS")
    if configured:
        return Path(configured).expanduser()
    if PIXEL_COUNT == 1000:
        candidates = (
            ROOT / "captures_26" / "led_positions.json",
            ROOT / "led_positions.json",
            ROOT / "flipped_led_positions.json",
        )
        return next((candidate for candidate in candidates if candidate.is_file()), None)
    candidate = ROOT / f"led_positions_{PIXEL_COUNT}.json"
    return candidate if candidate.is_file() else None


def estimated_positions():
    """Approximate an evenly wrapped strand until a camera map is available."""
    points = []
    for index in range(PIXEL_COUNT):
        height = index / max(1, PIXEL_COUNT - 1)
        radius = 29 + 340 * (1 - height)
        angle = index * math.tau / 13
        points.append((radius * math.cos(angle), height * 720, radius * math.sin(angle)))
    return points


def read_positions(path=None):
    if path is None:
        path = positions_path()
        if path is None:
            return estimated_positions()

    data = json.loads(Path(path).read_text(encoding="utf-8-sig"))
    raw = data.get("ledPositions", data) if isinstance(data, dict) else data
    if not isinstance(raw, (dict, list)) or len(raw) != PIXEL_COUNT:
        raise ValueError(f"Expected a position for each of the {PIXEL_COUNT} LEDs.")

    points = []
    for index in range(PIXEL_COUNT):
        try:
            point = raw[index] if isinstance(raw, list) else raw[str(index)]
            if all(axis in point for axis in "xyz"):
                x, y, z = (float(point[axis]) for axis in "xyz")
            else:
                # Capture files wrapped in ledPositions use image Y, increasing downwards.
                x, image_y, z = (float(point[axis]) for axis in "XYZ")
                y = -image_y
        except (KeyError, TypeError, ValueError) as error:
            raise ValueError(f"Invalid position for LED {index}.") from error
        if not all(math.isfinite(value) for value in (x, y, z)):
            raise ValueError(f"Non-finite position for LED {index}.")
        points.append((x, y, z))
    base = min(y for _, y, _ in points)
    if max(y for _, y, _ in points) == base:
        raise ValueError("The LED map must have a nonzero height.")
    return [(x, y - base, z) for x, y, z in points]


def write_legacy_maps(points, destination):
    center_x = sum(x for x, _, _ in points) / len(points)
    center_z = sum(z for _, _, z in points) / len(points)

    def save(name, coords):
        indexed = {index: {"x": x, "y": y, "z": z} for index, (x, y, z) in enumerate(coords)}
        (destination / name).write_text(json.dumps(indexed), encoding="utf-8")

    save("led_positions.json", points)
    save("led_positions_centered.json", ((x - center_x, y, z - center_z) for x, y, z in points))
