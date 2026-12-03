"""The ten classic Omnitrix transformations on a mapped LED strand."""

import argparse
import hashlib
import json
import math
from pathlib import Path

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import centered_volume, height_angles, pack_frame, ramp

TAU = math.tau
CLIP_DIR = Path(__file__).resolve().parent / "alien_frames"


def wave(phase):
    return .5 + .5 * math.sin(phase)


def band(value, center, width):
    return max(0, 1 - abs(value - center) / width)


def distance(angle):
    return abs((angle + math.pi) % TAU - math.pi)


def heatblast(points):
    lava = ramp((24, 1, 1), (255, 103, 10))
    flame = ramp((255, 103, 10), (255, 244, 146))
    for_phase = [(height, angle * 3 + height * 10, angle * 7 - height * 17)
                 for height, angle in height_angles(points)]

    def frame(turn):
        for height, plume, spark in for_phase:
            lift = wave(plume - turn * 5 + 1.25 * math.sin(spark + turn * 2))
            fuel = (.28 + .72 * lift) * (.96 - .50 * height)
            ember = wave(spark - turn * 7) ** 10 * wave(plume - turn * 2)
            glow = min(1, fuel + ember * .57)
            yield lava[int(glow * 90)] if glow < .70 else flame[int((glow - .70) * 210)]

    return frame


def wildmutt(points):
    fur = ramp((9, 2, 0), (255, 117, 21))
    slash = ramp((171, 54, 8), (255, 226, 150))
    surface = height_angles(points)

    def frame(turn):
        heading = turn * 2
        attack = wave(turn * 4) ** 4
        for height, angle in surface:
            prowling = wave(angle * 2 - turn * 2 + height * 7) ** 3
            offset = distance(angle - heading - height * 2.4)
            rake = band((height * 3.6 + .67 * math.sin(angle - heading)) % 1, .50, .19)
            strike = attack * rake * max(0, 1 - offset / 1.35)
            yield slash[int(63 * strike)] if strike > .23 else fur[int(63 * (.12 + .76 * prowling))]

    return frame


def diamondhead(points):
    crystal = ramp((5, 30, 35), (96, 228, 197))
    gleam = ramp((58, 159, 141), (233, 255, 246))
    facets = []
    for height, angle in height_angles(points):
        shard = math.floor(angle / TAU * 8 + height * 4)
        facets.append((height, angle, shard * .87 + math.floor(height * 8) * 1.3))

    def frame(turn):
        for height, angle, facet in facets:
            refraction = wave(facet - turn * 2)
            edge = wave(height * 20 + angle * 6 - turn * 4) ** 9
            glint = edge * refraction
            yield gleam[int(glint * 63)] if glint > .31 else crystal[int(63 * (.26 + .61 * refraction))]

    return frame


def xlr8(points):
    trail = ramp((2, 8, 33), (22, 178, 255))
    core = ramp((29, 163, 252), (216, 255, 255))
    track = [(height, angle - height * 5.5) for height, angle in height_angles(points)]

    def frame(turn):
        for height, phase in track:
            lap = (phase - turn * 4) % TAU
            echo = (phase + height * 2.1 - turn * 4 - math.pi) % TAU
            speed = max(max(0, 1 - lap / 2.4) ** 2, .50 * max(0, 1 - echo / 1.9) ** 2)
            yield core[int(63 * speed)] if speed > .74 else trail[int(63 * speed)]

    return frame


def grey_matter(points):
    mind = ramp((13, 20, 25), (178, 218, 192))
    thought = ramp((35, 105, 55), (196, 255, 122))
    nodes = [(height, int((angle / TAU * 12) % 12), angle) for height, angle in height_angles(points)]

    def frame(turn):
        for height, cell, angle in nodes:
            scan = wave(height * 17 + cell * .87 - turn * 3)
            axon = wave(angle * 5 - height * 25 + turn * 2) ** 8
            signal = axon * wave(height * 12 - cell * 1.4 - turn * 5)
            yield thought[int(63 * signal)] if signal > .33 else mind[int(63 * (.16 + .46 * scan))]

    return frame


def four_arms(points):
    muscle = ramp((22, 1, 4), (219, 24, 31))
    impact = ramp((232, 56, 39), (255, 240, 202))
    surface = height_angles(points)

    def frame(turn):
        for height, angle in surface:
            sector = (angle / TAU * 4) % 4
            arm = int(sector)
            age = (turn / TAU * 3 + .11 * arm) % 1
            force = band(height, age * 1.4 - .11, .18) * max(0, 1 - age * .8)
            force *= .38 + .62 * band(sector % 1, .5, .56)
            body = .26 + .50 * wave(angle * 4 + height * 9 - turn * 2)
            yield impact[int(63 * force)] if force > .34 else muscle[int(63 * max(force, body))]

    return frame


def stinkfly(points):
    vapor = ramp((6, 17, 2), (96, 203, 35))
    wings = ramp((92, 152, 26), (232, 255, 88))
    surface = height_angles(points)

    def frame(turn):
        for height, angle in surface:
            plume = wave(height * 18 + angle * 3 - turn * 4 + 1.5 * math.sin(angle * 2 + turn))
            wing = wave(angle * 4 + turn * 7 - height * 7) ** 7
            flutter = wing * max(0, 1 - abs(height - .69) * 2.7) * (.54 + .46 * plume)
            yield wings[int(63 * flutter)] if flutter > .29 else vapor[int(63 * plume ** 2)]

    return frame


def ripjaws(points):
    ocean = ramp((1, 5, 30), (12, 157, 213))
    bite = ramp((69, 135, 145), (210, 255, 237))
    surface = height_angles(points)

    def frame(turn):
        for height, angle in surface:
            caustic = wave(height * 23 + angle * 4 + turn * 3) * wave(height * 15 - angle * 5 - turn * 2)
            teeth = wave(angle * 12 + height * 19 - turn * 5) ** 6
            flash = teeth * band(height, .58 + .28 * math.sin(turn * 2 + angle), .21)
            yield bite[int(63 * flash)] if flash > .26 else ocean[int(63 * (.14 + .80 * caustic))]

    return frame


def upgrade(points):
    matrix = ramp((0, 8, 3), (34, 235, 92))
    signal = ramp((83, 217, 123), (203, 255, 220))
    circuits = []
    for height, angle in height_angles(points):
        axial = (angle / TAU * 10) % 10
        vertical = height * 12
        trace = max(band(axial % 1, .48, .25), band(vertical % 1, .48, .21))
        circuits.append((height, angle, int(axial), trace))

    def frame(turn):
        for height, angle, column, trace in circuits:
            packet = wave(height * 21 + column * 1.4 - turn * 5) ** 5
            pulse = trace * packet
            glow = trace * (.22 + .72 * wave(angle * 3 - turn * 2))
            yield signal[int(63 * pulse)] if pulse > .53 else matrix[int(63 * glow)]

    return frame


def ghostfreak(points):
    veil = ramp((7, 3, 20), (144, 108, 204))
    eye = ramp((104, 42, 163), (246, 191, 255))
    volume = centered_volume(points)

    def frame(turn):
        for x, height, z in volume:
            angle = math.atan2(z, x)
            drift = wave(angle * 3 - height * 12 + turn * 2 + math.sin(turn + height * 7))
            fade = .45 + .55 * wave(height * 5 + turn)
            stare = band(height, .16 + .12 * math.sin(turn * 2), .14) * max(0, 1 - distance(angle - turn) / .52)
            yield eye[int(63 * stare)] if stare > .21 else veil[int(63 * drift ** 3 * fade)]

    return frame


EFFECTS = {
    "omnitrix_heatblast": (heatblast, 8), "omnitrix_wildmutt": (wildmutt, 8),
    "omnitrix_diamondhead": (diamondhead, 9), "omnitrix_xlr8": (xlr8, 5),
    "omnitrix_grey_matter": (grey_matter, 9), "omnitrix_four_arms": (four_arms, 8),
    "omnitrix_stinkfly": (stinkfly, 9), "omnitrix_ripjaws": (ripjaws, 10),
    "omnitrix_upgrade": (upgrade, 8), "omnitrix_ghostfreak": (ghostfreak, 12),
}


def clip_key(name, points):
    renderers = (Path(__file__), Path(__file__).with_name("spatial_effects.py"))
    source = b"\0".join(path.read_bytes().replace(b"\r\n", b"\n") for path in renderers)
    layout = json.dumps((name, FRAME_TIME, points), separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(source + b"\0" + layout).digest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=EFFECTS)
    parser.add_argument("--positions", type=Path)
    parser.add_argument("--bake-dir", type=Path)
    args = parser.parse_args()
    if not (args.effect or args.bake_dir):
        parser.error("choose an effect or use --bake-dir to bake all ten")
    points = read_positions(args.positions)
    if args.bake_dir:
        for name in (args.effect,) if args.effect else EFFECTS:
            factory, period = EFFECTS[name]
            frame = factory(points)
            count = round(period / FRAME_TIME)
            frames = (pack_frame(frame(index * TAU / count)) for index in range(count))
            write_clip(args.bake_dir / (name + ".rgb"), clip_key(name, points), frames)
        return
    saved = open_clip(CLIP_DIR / (args.effect + ".rgb"), clip_key(args.effect, points))
    if saved:
        with saved[0]:
            play(clip=saved)
    else:
        factory, period = EFFECTS[args.effect]
        frame = factory(points)
        play(render=lambda elapsed: pack_frame(frame(elapsed * TAU / period)))


if __name__ == "__main__":
    main()
