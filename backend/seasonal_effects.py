"""Mapped neon tubes and Santa's velvet jacket."""

import argparse
from hashlib import sha256
import json
from math import atan2, cos, pi, sin, tau
from pathlib import Path

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import blend, centered_volume, pack_frame, scale

CLIPS = Path(__file__).resolve().parent / "seasonal_frames"
PERIODS = {"neon_sign": 144, "santas_jacket": 90}
NEON = ((255, 8, 84), (255, 77, 4), (249, 255, 11), (23, 255, 38),
        (7, 248, 255), (28, 72, 255), (173, 24, 255))
TUBE_EVENTS = ((52, 3), (116, 1))
GOLD = (241, 151, 23)
FRONT = pi / 2


def bound(value):
    return max(0, min(1, value))


def wave(phase):
    return .5 + .5 * sin(phase)


def front_offset(x, z):
    return (atan2(z, x) - FRONT + pi) % tau - pi


def neon_sign(points):
    mapped = [(y + .5, 9 * x + 5 * (y + .5), 8 * z - 4 * x) for x, y, z in centered_volume(points)]

    def frame(elapsed):
        time = elapsed % PERIODS["neon_sign"]
        turn = tau * time / 18
        dim = [1] * len(NEON)
        for at, ribbon in TUBE_EVENTS:
            age = time - at
            if 0 <= age < .78:
                dim[ribbon] = .13 + .87 * (1 - sin(pi * age / .78) ** 2 * cos(24 * age) ** 2)
        descending = time * len(NEON) / 18
        for height, across, depth in mapped:
            place = height * len(NEON) + descending + .14 * sin(across - turn) + .05 * sin(depth + turn * 2)
            band = int(place // 1)
            distance = abs(place - band - .5)
            core = bound(1 - distance / .19) ** .55
            halo = bound(1 - distance / .42) ** 1.7
            index = band % len(NEON)
            yield scale(NEON[index], (.62 * core + .38 * halo) * dim[index])
    return frame


def jacket_details(volume):
    coordinates = [(y + .5, front_offset(x, z)) for x, y, z in volume]
    belt = [index for index, (height, _) in enumerate(coordinates) if .35 <= height < .45]
    chest = [index for index, (height, _) in enumerate(coordinates) if .45 <= height < .85]
    trim = {}
    for index in belt:
        height, angle = coordinates[index]
        across, rise = abs(angle) / .68, abs(height - .40) / .047
        edge = max(across, rise)
        if across < 1.19 and rise < 1.16 and edge > .69:
            trim[index] = .60 + .4 * bound(1 - abs(edge - .91) / .40)
    if belt and len(trim) < 4:
        for angle, height in ((-.55, .428), (.55, .428), (-.55, .374), (.55, .374)):
            index = min(belt, key=lambda i: ((coordinates[i][1] - angle) * .09) ** 2 + (coordinates[i][0] - height) ** 2)
            trim[index] = .90
    for height in (.52, .63, .74):
        cluster = [index for index in chest if abs(coordinates[index][0] - height) < .031 and abs(coordinates[index][1]) < .24]
        if not cluster and chest:
            cluster = [min(chest, key=lambda i: (coordinates[i][1] * .135) ** 2 + (coordinates[i][0] - height) ** 2)]
        trim.update((index, .89) for index in cluster)
    return coordinates, trim


def santas_jacket(points):
    volume = centered_volume(points)
    coordinates, trim = jacket_details(volume)
    mapped = [(height, angle, 11 * x + 7 * z + 13 * y, 17 * z - 9 * x - 8 * y, (index * 73 % 137) / 137)
              for index, ((x, y, z), (height, angle)) in enumerate(zip(volume, coordinates))]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["santas_jacket"]
        age = (elapsed - 20) % 30
        gleam = -0.72 + age * .59
        for index, (height, angle, grain, nap, fiber) in enumerate(mapped):
            gold = trim.get(index)
            if gold:
                shine = bound(1 - abs(gleam - (angle * .39 + height - .51)) / .185) if age < 2.8 else 0
                color = blend(GOLD, (255, 237, 158), min(.85, shine) ** 2)
                yield scale(color, gold)
            elif height < .15 or height >= .85:
                soft = .60 + .26 * wave(nap) + .14 * wave(fiber * tau + turn * (3 + index % 4))
                yield scale((255, 229, 188), soft)
            elif .35 <= height < .45:
                yield (9, 4, 4)
            else:
                velvet = wave(grain + .53 * sin(nap + turn * 3) + .22 * sin(turn * 5 + nap))
                yield blend((65, 2, 15), (180, 7, 30), velvet ** 1.34)
    return frame


EFFECTS = {"neon_sign": neon_sign, "santas_jacket": santas_jacket}


def clip_key(effect, points):
    paths = (Path(__file__), Path(__file__).with_name("spatial_effects.py"))
    sources = b"\0".join(path.read_bytes().replace(b"\r\n", b"\n") for path in paths)
    layout = json.dumps((effect, FRAME_TIME, points), separators=(",", ":")).encode()
    return sha256(sources + layout).digest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=EFFECTS)
    parser.add_argument("--positions", type=Path)
    parser.add_argument("--bake-dir", type=Path)
    args = parser.parse_args()
    if not args.bake_dir and not args.effect:
        parser.error("choose an effect or a bake directory")
    points = read_positions(args.positions)
    if args.bake_dir:
        for name in (args.effect,) if args.effect else EFFECTS:
            frame = EFFECTS[name](points)
            frames = (pack_frame(frame(tick * FRAME_TIME)) for tick in range(round(PERIODS[name] / FRAME_TIME)))
            write_clip(args.bake_dir / (name + ".rgb"), clip_key(name, points), frames)
            print(name, flush=True)
        return
    clip = open_clip(CLIPS / (args.effect + ".rgb"), clip_key(args.effect, points))
    if clip:
        with clip[0]:
            play(clip=clip)
    else:
        frame = EFFECTS[args.effect](points)
        play(render=lambda elapsed: pack_frame(frame(elapsed)))


if __name__ == "__main__":
    main()
