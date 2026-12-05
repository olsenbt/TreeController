"""Render the December 5–9 Advent effects on either tree."""

import argparse
from hashlib import sha256
import json
from math import atan2, cos, pi, sin, tau
from pathlib import Path
from random import Random

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import blend, height_angles, pack_frame, scale

CLIPS = Path(__file__).resolve().parent / "advent_frames"
PERIODS = {"advent_fireplace": 12, "advent_northern_lights": 20, "advent_windy_day": 16}
FIRE_COLORS = ((85, 0, 0), (221, 20, 2), (255, 104, 6), (255, 219, 52))
SKY_COLORS = ((2, 4, 14), (38, 238, 144), (113, 67, 252), (164, 206, 255), (255, 249, 225))
STAR_PATHS = ((2.1, -2.7, .91, 1), (8.4, 1.25, .83, -1), (14.7, .30, .96, 1))
CHRISTMAS_COLORS = ((255, 0, 0), (255, 90, 0), (255, 207, 0), (0, 255, 0),
                    (0, 63, 255), (160, 0, 255), (255, 215, 165))
COLOR_SECONDS = 5
RUDOLPH_SECONDS = 10


def wave(phase):
    return .5 + .5 * sin(phase)


def bound(value):
    return max(0, min(1, value))


def fireplace(points):
    coordinates = height_angles(points)

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_fireplace"]
        for height, angle in coordinates:
            lean = .8 * sin(2 * angle - 3 * turn)
            tongue = wave(4 * angle + 9 * height - 5 * turn + lean)
            flicker = wave(7 * angle - 11 * height + 9 * turn)
            reach = .26 + .57 * tongue + .13 * flicker
            glow = bound((reach - height) * 3.6) * (.68 + .32 * flicker)
            heat = bound(1 - 1.16 * height + .13 * flicker - .14 * (1 - tongue))
            segment = min(2, int(heat * 3))
            color = blend(FIRE_COLORS[segment], FIRE_COLORS[segment + 1], heat * 3 - segment)
            yield scale(color, glow + .1 * (1 - height) * (1 - glow))
    return frame


def northern_lights(points):
    coordinates = height_angles(points)

    def frame(elapsed):
        elapsed %= PERIODS["advent_northern_lights"]
        turn = tau * elapsed / PERIODS["advent_northern_lights"]
        star = None
        for start, angle, height, direction in STAR_PATHS:
            age = (elapsed - start) / 1.45
            if 0 <= age < 1:
                star = (angle + direction * 2.9 * age, height - .54 * age, direction,
                        min(1, age * 9, (1 - age) * 6))
                break
        dark, green, violet, tail, tip = SKY_COLORS
        for height, angle in coordinates:
            drape = .5 + .17 * sin(2 * angle + turn) + .13 * cos(3 * angle - 2 * turn)
            ribbon = bound(1 - abs(height - drape) / .28) * wave(3 * angle + 15 * height - 4 * turn) ** 2
            overglow = bound(1 - abs(height - drape - .25) / .22) * wave(2 * angle - 3 * turn) ** 2
            light = blend(dark, green, ribbon * .71)
            light = blend(light, violet, overglow * .70)
            if star:
                azimuth, rise, direction, fade = star
                behind = direction * ((angle - azimuth + pi) % tau - pi)
                along = bound(1 + behind / .99) if behind < 0 else bound(1 - behind / .36)
                cross = bound(1 - abs(height - rise + .186 * behind) / .153) ** 1.6
                core = bound(1 - abs(behind) / .29)
                light = blend(light, blend(tail, tip, core), fade * along * cross)
            yield light
    return frame


def windy_day(points):
    coordinates = height_angles(points)

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_windy_day"]
        wind = 3 * turn + .47 * sin(3 * turn)
        for height, angle in coordinates:
            weave = .9 * sin(height * 7 + 2 * turn)
            strength = wave(2 * angle - 11 * height - wind + weave) ** 6
            whorl = wave(3 * angle + 18 * height - 5 * turn - weave) ** 11
            gust = .38 + .62 * wave(angle + 7 * height - 2 * turn) ** 2
            opacity = bound(.015 + .93 * strength * gust + .36 * whorl * (1 - strength))
            yield scale((247, 251, 255), opacity)
    return frame


def vintage_cycle(points):
    frames = tuple(pack_frame([color] * len(points)) for color in CHRISTMAS_COLORS)
    return lambda elapsed: frames[int(elapsed / COLOR_SECONDS) % len(frames)]


def rudolph(points):
    order = list(range(len(points)))
    Random().shuffle(order)
    black = bytes(3 * len(points))
    red = pack_frame([(255, 0, 0)])

    def frame(elapsed):
        index = order[int(elapsed / RUDOLPH_SECONDS) % len(order)] * 3
        return black[:index] + red + black[index + 3:]
    return frame


SPATIAL = {"advent_fireplace": fireplace, "advent_northern_lights": northern_lights, "advent_windy_day": windy_day}
SIMPLE = {"advent_vintage_cycle": vintage_cycle, "advent_rudolph": rudolph}
EFFECTS = SPATIAL.keys() | SIMPLE.keys()


def clip_key(effect, points):
    paths = (Path(__file__), Path(__file__).with_name("spatial_effects.py"))
    sources = b"\0".join(path.read_bytes().replace(b"\r\n", b"\n") for path in paths)
    layout = json.dumps((effect, FRAME_TIME, points), separators=(",", ":")).encode()
    return sha256(sources + layout).digest()


def bake_clip(effect, points, folder):
    frame = SPATIAL[effect](points)
    frames = (pack_frame(frame(tick * FRAME_TIME)) for tick in range(round(PERIODS[effect] / FRAME_TIME)))
    write_clip(folder / (effect + ".rgb"), clip_key(effect, points), frames)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=sorted(EFFECTS))
    parser.add_argument("--positions", type=Path)
    parser.add_argument("--bake-dir", type=Path)
    args = parser.parse_args()
    if not args.bake_dir and not args.effect:
        parser.error("choose an effect or a bake directory")
    if args.bake_dir and args.effect in SIMPLE:
        parser.error("only the spatial effects need to be baked")
    points = read_positions(args.positions)
    if args.bake_dir:
        for effect in (args.effect,) if args.effect else SPATIAL:
            bake_clip(effect, points, args.bake_dir)
            print(effect, flush=True)
    elif args.effect in SIMPLE:
        play(render=SIMPLE[args.effect](points))
    else:
        clip = open_clip(CLIPS / (args.effect + ".rgb"), clip_key(args.effect, points))
        if clip:
            with clip[0]:
                play(clip=clip)
        else:
            frame = SPATIAL[args.effect](points)
            play(render=lambda elapsed: pack_frame(frame(elapsed)))


if __name__ == "__main__":
    main()
