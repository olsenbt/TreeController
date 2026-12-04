"""Sample the real Day 4 renderer for the dossier's playback panel."""

import argparse
import json
from pathlib import Path

from led_map import read_positions
from marvel_effects import SUBJECTS, animation, geometry
from spatial_effects import pack_frame


def spaced_samples(points, count):
    """Cover all three axes, including sections with a sparse scan."""
    nearest = [float("inf")] * len(points)
    selected = []
    index = max(range(len(points)), key=lambda item: points[item].y)
    for _ in range(min(len(points), count)):
        selected.append(index)
        point = points[index]
        for item, neighbor in enumerate(points):
            distance = (point.x - neighbor.x)**2 + (point.y - neighbor.y)**2 + (point.z - neighbor.z)**2
            nearest[item] = min(nearest[item], distance)
        nearest[index] = -1
        index = max(range(len(points)), key=nearest.__getitem__)
    return sorted(selected)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--positions", required=True, type=Path)
    parser.add_argument("--destination", required=True, type=Path)
    args = parser.parse_args()
    output = args.destination
    output.mkdir(parents=True, exist_ok=True)
    volume = geometry(read_positions(args.positions))
    samples = [volume[index] for index in spaced_samples(volume, 162)]
    frame_rate = 16
    layout = {
        "fps": frame_rate,
        "points": [[round(point.x, 4), round(point.y, 4), round(point.z, 4)] for point in samples],
    }
    (output / "telemetry-layout.json").write_text(json.dumps(layout, separators=(",", ":")) + "\n", encoding="utf-8")
    for name in sorted(SUBJECTS):
        render, intro, duration = animation(name, samples)
        with (output / (name + ".telemetry")).open("wb") as file:
            for tick in range(round(duration * frame_rate)):
                file.write(pack_frame(render(intro + tick / frame_rate)))


if __name__ == "__main__":
    main()
