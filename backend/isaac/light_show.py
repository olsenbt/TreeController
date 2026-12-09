"""Tree lighting for the private character picker."""

import argparse
from hashlib import sha256
import json
from math import atan2, cos, hypot, pi, sin, tau
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
sys.path.append(str(ROOT.parent))

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import blend, centered_volume, pack_frame, scale

REGISTRY = (ROOT / "profiles.json").read_bytes()
PROFILES = {f"private_advent_{i:02d}": row[4:] for i, row in enumerate(json.loads(REGISTRY))}
PERIOD = 8


def rgb(value):
    return tuple(bytes.fromhex(value))


def wave(value):
    return .5 + .5 * sin(value)


def band(value, center, radius):
    return max(0, 1 - abs(value - center) / radius)


def dice(p, t, n):
    x, y, z, angle, radius, index = p
    flip = t * n
    plane = x * cos(flip) + z * sin(flip)
    grid = wave(23 * y) ** 8 * wave(23 * plane + n) ** 8
    faces = band(abs(plane), .21, .18) * band(abs(y), .24, .18)
    return faces * .65, grid * wave(flip) ** 3


def pulse(p, t, n):
    _, y, _, angle, radius, _ = p
    distance = hypot(radius, y * 1.1)
    beat = wave(t * n)
    return band(distance, .24 + .25 * beat, .25), band(distance, .16 + .31 * beat, .10) * beat ** 3


def coins(p, t, n):
    x, y, z, angle, radius, index = p
    tumble = angle + t * n
    rim = band(y + .18 * sin(tumble), .28 * cos(t * 2), .20) * wave(n * tumble) ** 5
    sparkle = wave(index * 1.64 + t * 5) ** 15
    return rim, rim * (.21 + .79 * sparkle)


def sigil(p, t, n):
    _, y, _, angle, radius, _ = p
    fold = cos(n * angle - t * 2)
    rune = band(radius + .49 * abs(y), .31 + .06 * fold, .10)
    return rune, rune * wave(y * 13 - t * n) ** 6


def scatter(p, t, n):
    _, y, _, angle, _, index = p
    seed = (index * 43 % 127) / 127
    cloud = wave(angle + 10 * y + t * 2) ** 4
    ember = wave(t * n + seed * tau + y * 11) ** 20
    return cloud * (.4 + .5 * seed), ember * cloud


def wings(p, t, n):
    x, y, z, angle, _, _ = p
    span = abs(x)
    wing = band(y, .40 * span + .20 * sin(t * n + 6 * span), .18)
    return wing * (1 - .6 * abs(z)), wing * wave(21 * x - t * 4 + angle) ** 5


def impact(p, t, n):
    _, y, _, angle, radius, _ = p
    shock = (t * n / tau) % 1
    distance = hypot(radius, y + .5)
    ring = band(distance, shock * 1.14, .19) * (1 - shock * .65)
    return ring * .77, ring ** 3


def beam(p, t, n):
    x, y, z, _, _, _ = p
    angle = t * (1 if n < 5 else 2)
    across = x * cos(angle) - z * sin(angle)
    along = x * sin(angle) + z * cos(angle)
    width = .10 + .04 * (n % 3)
    ray = band(hypot(across, y - .13 * sin(angle + along * n)), 0, width)
    charge = wave(t * n - .7) ** 2
    edge = band(across - .08 * sin(t * n + y * 17), 0, width * 2.7)
    return max(ray * .75, edge * .30) * charge, ray ** 2 * charge


def revive(p, t, n):
    _, y, _, angle, radius, _ = p
    rise = ((t / tau) % 1) * 1.42 - .68
    flame = band(y, rise + .07 * cos(angle * 4), .25)
    return flame, flame ** 3 * band(radius, .19, .26)


def prism(p, t, n):
    x, y, z, angle, radius, _ = p
    facet = wave(t * n + 12 * y + 5 * angle + cos(x * 12 - z * 9)) ** 5
    slice = band(x * cos(t) + z * sin(t) - .40 * y, 0, .13)
    return max(facet * .88, slice * .52), facet * slice


def ghost(p, t, n):
    _, y, _, angle, radius, _ = p
    ripple = wave(angle - t * n + 14 * y + 8 * radius) ** 4
    aura = band(y, .08 + .28 * cos(t * 2 + angle), .23)
    return aura * (.4 + .6 * ripple), aura * ripple ** 3


def orbit(p, t, n):
    _, y, _, angle, radius, _ = p
    heading = wave(n * angle - 2 * t) ** 7
    swarm = heading * band(y, .26 * sin(3 * angle + t * 2), .26)
    return swarm, swarm ** 3


def shots(p, t, n):
    x, y, z, angle, _, _ = p
    trajectory = wave(n * angle + .4 * sin(t) - t) ** 10
    height = .52 - 1.2 * ((t * 3 / tau - x * .3) % 1)
    splash = trajectory * band(y + .15 * z, height, .21)
    return splash, splash ** 2


def void(p, t, n):
    _, y, _, angle, radius, _ = p
    distance = hypot(radius, y)
    inward = .66 - .64 * ((t * 2 / tau) % 1)
    ring = band(distance, inward, .18)
    return ring, ring * wave(angle * 5 - t * n) ** 9


def blade(p, t, n):
    x, y, z, _, _, _ = p
    position = x * cos(t) + z * sin(t) + .6 * y - .52 * sin(t * n)
    slash = band(position, 0, .11) * wave(t * n) ** 3
    return band(position, .07, .22) * .72, slash


def wisps(p, t, n):
    _, y, _, angle, radius, index = p
    wisp = wave(n * angle + t * 3) ** 10
    rise = .32 * sin(angle * 2 - t)
    glow = wisp * band(y, rise, .23)
    return glow, glow ** 3 * wave((index % 11) + t * 4)


def twins(p, t, n):
    x, y, z, _, _, _ = p
    across = x * cos(t * n) + z * sin(t * n)
    left = band(hypot(across - .25, y - .14), .15, .18)
    right = band(hypot(across + .25, y + .14), .16, .17)
    return left, right


FIELDS = {field.__name__: field for field in (dice, pulse, coins, sigil, scatter, wings, impact, beam, revive,
                                            prism, ghost, orbit, shots, void, blade, wisps, twins)}


def waveform(script, points):
    style, dark, main, peak, setting = PROFILES[script]
    dark, main, peak = map(rgb, (dark, main, peak))
    shape = FIELDS[style]
    volume = [(x, y, z, atan2(z, x), hypot(x, z), i)
              for i, (x, y, z) in enumerate(centered_volume(points))]

    def frame(elapsed):
        t = tau * elapsed / PERIOD
        for item in volume:
            body, spark = shape(item, t, setting)
            yield blend(blend(scale(dark, .42), main, min(1, body)), peak, min(1, spark))
    return frame


def key(script, points):
    return sha256(Path(__file__).read_bytes().replace(b"\r\n", b"\n") + REGISTRY.replace(b"\r\n", b"\n") +
                  json.dumps((script, FRAME_TIME, points), separators=(",", ":")).encode()).digest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=sorted(PROFILES))
    parser.add_argument("--positions", type=Path)
    parser.add_argument("--bake-dir", type=Path)
    args = parser.parse_args()
    if not args.bake_dir and not args.effect:
        parser.error("choose an effect or a bake directory")
    points = read_positions(args.positions)
    if args.bake_dir:
        for name in (args.effect,) if args.effect else PROFILES:
            frame = waveform(name, points)
            packed = (pack_frame(frame(tick * FRAME_TIME)) for tick in range(round(PERIOD / FRAME_TIME)))
            write_clip(args.bake_dir / (name + ".rgb"), key(name, points), packed)
        print(len(PROFILES), "character profiles", flush=True)
        return
    clip = open_clip(ROOT / "frames" / (args.effect + ".rgb"), key(args.effect, points))
    if clip:
        with clip[0]:
            play(clip=clip)
    else:
        frame = waveform(args.effect, points)
        play(render=lambda elapsed: pack_frame(frame(elapsed)))


if __name__ == "__main__":
    main()
