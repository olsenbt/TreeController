"""Coordinate-driven effects for the configured LED strand."""

import argparse
import colorsys
import hashlib
import json
import math
from pathlib import Path

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import PIXEL_COUNT, read_positions

BRIGHTNESS = bytes(int(channel * .28) for channel in range(256))
CLIP_DIR = Path(__file__).resolve().parent / "spatial_frames"
AURORA_PERIOD = 20
COMET_PERIOD = 4 / .19
PRISM_PERIOD = 48
SNOW_PERIOD = 12
AURORA_COLORS = ((0, 255, 72), (114, 0, 255), (0, 74, 255))
COMET_COLORS = ((255, 121, 0), (0, 106, 255))
AXIS_COLORS = ((255, 50, 30), (25, 255, 70), (30, 120, 255))
BLOOM_PALETTE = ((255, 72, 0), (255, 0, 116), (0, 206, 255),
                 (138, 0, 255), (255, 162, 0), (0, 255, 90))


def scale(color, strength):
    return tuple(int(channel * strength) for channel in color)


def blend(first, second, amount):
    return tuple(int(a + (b - a) * amount) for a, b in zip(first, second))


def normalize(points):
    axes = list(zip(*points))
    low = [min(axis) for axis in axes]
    span = [max(axis) - minimum or 1 for axis, minimum in zip(axes, low)]
    return [tuple((value - minimum) / width for value, minimum, width in zip(point, low, span)) for point in points]


def aurora_curtain(points):
    center_x = sum(x for x, _, _ in points) / len(points)
    center_z = sum(z for _, _, z in points) / len(points)
    height = max(y for _, y, _ in points)
    phases = []
    for x, y, z in points:
        azimuth = math.atan2(z - center_z, x - center_x)
        base = y / height
        start = blend(AURORA_COLORS[0], AURORA_COLORS[2], base * .25)
        end = blend(AURORA_COLORS[1], AURORA_COLORS[2], base * .25)
        delta = tuple(b - a for a, b in zip(start, end))
        phases.append((2 * azimuth + 11 * base, 5 * base - azimuth, start, delta))

    def frame(elapsed):
        turn = elapsed * math.tau / AURORA_PERIOD
        lift = turn * 4
        sway = turn * 3
        for phase, fold, (red, green, blue), (dr, dg, db) in phases:
            ridge = (.5 + .5 * math.cos(phase - lift + .75 * math.sin(fold + sway))) ** 4
            # Keep the complementary curtains distinct except along a narrow seam.
            silk = min(1, max(0, .5 + 2.4 * math.sin(fold + turn)))
            strength = .035 + ridge * (.54 + .37 * silk)
            yield (int((red + silk * dr) * strength), int((green + silk * dg) * strength),
                   int((blue + silk * db) * strength))
    return frame


def comet_trails(points):
    center_x = sum(x for x, _, _ in points) / len(points)
    center_z = sum(z for _, _, z in points) / len(points)
    height = max(y for _, y, _ in points)
    segments = []
    for x, y, z in points:
        rise = y / height
        phase = math.atan2(z - center_z, x - center_x) - rise * 9.5
        segments.append((rise, math.cos(phase), math.sin(phase)))

    def frame(elapsed):
        heads = []
        for number, color in enumerate(COMET_COLORS):
            cycle = (elapsed * .19 + number * .5) % 1
            tip = 1.13 - 1.61 * cycle
            turn = elapsed * 3 * math.tau / COMET_PERIOD + number * math.pi
            heads.append((tip, math.cos(turn), math.sin(turn), color))
        for rise, cos_phase, sin_phase in segments:
            light = (1, 2, 7)
            for tip, cos_turn, sin_turn, color in heads:
                tail = rise - tip
                if not -.05 < tail < .39:
                    continue
                alignment = cos_phase * cos_turn + sin_phase * sin_turn
                if alignment < .68:
                    continue
                glow = (alignment - .68) / .32
                intensity = glow * ((1 - tail / .39) ** 3 if tail >= 0 else 1 + tail / .05)
                hot_core = max(0, 1 - abs(tail) / .09) * glow
                light = scale(blend(color, (255, 247, 218), hot_core ** 4), intensity)
                break
            yield light
    return frame


def centered_volume(points):
    xs, ys, zs = zip(*points)
    x_min, x_max = min(xs), max(xs)
    y_min, y_max = min(ys), max(ys)
    z_min, z_max = min(zs), max(zs)
    center_x, center_z = (x_min + x_max) / 2, (z_min + z_max) / 2
    width = max(x_max - x_min, z_max - z_min) or 1
    height = y_max - y_min or 1
    return [((x - center_x) / width, (y - y_min) / height - .5, (z - center_z) / width)
            for x, y, z in points]


def prism_rift(points):
    """Sweep a tilted plane through the volume and split its edges into color."""
    volume = centered_volume(points)

    def frame(elapsed):
        cycle = elapsed * math.tau / PRISM_PERIOD
        turn = cycle * 4
        cosine, sine = math.cos(turn), math.sin(turn)
        tilt = .83 * math.cos(cycle * 3)
        offset = .36 * math.sin(cycle * 6)
        for x, y, z in volume:
            tangent = z * cosine - x * sine
            distance = x * cosine + z * sine + tilt * y - offset
            # Refraction widens along the plane's edge and ripples along its face.
            split = .14 + .11 * abs(tangent + .6 * y)
            distance += .045 * math.sin(13 * y + 11 * tangent - cycle * 21)
            crest = .54 + .46 * math.cos(10 * tangent - 8 * y - cycle * 20) ** 2
            core = max(0, 1 - abs(distance) / .097) ** 1.35 * crest
            magenta = max(0, 1 - abs(distance + split) / .152) ** 1.6
            cyan = max(0, 1 - abs(distance - split) / .152) ** 1.6
            amber = max(0, 1 - abs(distance + 1.9 * split) / .085) ** 2 * crest
            yield (int(min(255, 4 + 248 * core + 244 * magenta + 210 * amber)),
                   int(min(255, 3 + 240 * core + 184 * cyan + 82 * amber)),
                   int(min(255, 11 + 228 * core + 125 * magenta + 244 * cyan)))

    return frame


def lantern_bloom(points):
    """Grow petaled shells from different points inside the tree."""
    volume = centered_volume(points)
    launches = []
    cadence = 2.1
    for index, height in enumerate((-.27, .04, -.12, .28, -.21, .14)):
        angle = index * math.tau / len(BLOOM_PALETTE) * 2.5
        origin_x, origin_z = .24 * math.cos(angle), .24 * math.sin(angle)
        paths = []
        for x, y, z in volume:
            dx, dy, dz = x - origin_x, y - height, z - origin_z
            radius = math.sqrt(dx * dx + dy * dy + dz * dz)
            azimuth = math.atan2(dz, dx)
            petals = .5 + .5 * math.cos(4 * azimuth + 9 * dy + angle)
            paths.append((radius * (.88 + .22 * petals), .60 + .40 * petals))
        launches.append(paths)

    def frame(elapsed):
        number = int(elapsed / cadence)
        age = elapsed % cadence
        shells = []
        for index, life in ((number, age), (number - 1, age + cadence)):
            if life >= 3.1:
                continue
            index %= len(launches)
            radius = .46 * life - .042 * life * life
            fade = min(1, life / .16, (3.1 - life) / 1.15)
            shells.append((launches[index], BLOOM_PALETTE[index], radius, fade))

        for index in range(len(volume)):
            strongest = 0
            light = (4, 1, 9)
            for paths, color, radius, fade in shells:
                target, petal = paths[index]
                gap = radius - target
                glow = max(0, 1 - abs(gap) / .12) ** 1.55
                wake = max(0, 1 - abs(gap - .15) / .17) ** 2 * .31
                strength = min(1, (glow + wake) * petal * fade)
                if strength > strongest:
                    strongest = strength
                    light = scale(blend(color, (255, 248, 220), glow ** 6 * .30), strength)
            yield light

    return frame


def map_sweep(points):
    positions = normalize(points)

    def frame(elapsed):
        axis = int(elapsed / 3) % 3
        plane = (elapsed % 3) / 3
        for position in positions:
            distance = abs(position[axis] - plane)
            yield scale(AXIS_COLORS[axis], max(.012, 1 - distance * 14))
    return frame


def height_angles(points):
    return [(y + .5, math.atan2(z, x)) for x, y, z in centered_volume(points)]


def ramp(low, high):
    return [blend(low, high, level / 63) for level in range(64)]


def disco(points):
    """Rotate mirrored color tiles with short, scattered white reflections."""
    palette = ((255, 0, 102), (88, 0, 255), (0, 154, 255),
               (0, 255, 64), (255, 160, 0), (255, 40, 0))
    tiles = [ramp(scale(color, .20), color) for color in palette]
    bulbs = [(angle * 2.3 + height * 5.6, int(height * 5) % 2, (index * 73) % 101)
             for index, (height, angle) in enumerate(height_angles(points))]

    def frame(elapsed):
        turn = elapsed * 2
        beat = elapsed * 2
        reflection = int(beat % 24) * 29
        shimmer = int(23 - 19 * math.cos(math.tau * beat))
        for phase, row, glint in bulbs:
            position = (phase + turn) % 12
            tile = int(position)
            facet = 1 - 2 * abs(position - tile - .5)
            if (glint + reflection) % 101 < 6 and facet > .52 and shimmer > 33:
                yield (255, 246, 240)
            else:
                yield tiles[(tile + row * 3) % len(tiles)][shimmer + int(facet * 21)]

    return frame


def spiderman_webs(points):
    """Shoot forked white webs up both sides, then leave a luminous mesh behind."""
    bulbs = height_angles(points)
    red = ramp((198, 8, 24), (255, 255, 255))
    blue = ramp((12, 40, 181), (255, 255, 255))
    suit = [red if math.cos(2 * angle + 5 * height) > -.25 else blue
            for height, angle in bulbs]
    paths = []
    for shot in range(6):
        heading = shot * math.pi / 6
        web = []
        for (height, angle), color in zip(bulbs, suit):
            offset = (angle - heading - .64 * height + math.pi / 2) % math.pi - math.pi / 2
            fork = .16 + height * .54
            strand = min(abs(offset), abs(abs(offset) - fork))
            thread = max(0, 1 - strand / .33)
            crossbar = max(0, 1 - abs((height * 5.5) % 1 - .5) * 5)
            mesh = max(thread, crossbar * max(0, 1 - abs(offset) / (fork + .26)))
            web.append((height, color, mesh))
        paths.append(web)

    def frame(elapsed):
        cadence = 2.65
        head = (elapsed % cadence) * .93 - .16
        for height, color, mesh in paths[int(elapsed / cadence) % len(paths)]:
            trail = head - height
            if mesh and -.08 < trail < .62:
                intensity = min(1, mesh * 2 * (1 - abs(trail) / (.08 if trail < 0 else .62)))
                yield color[int(intensity * 63)]
            else:
                yield color[0]

    return frame


def snow_globe(points):
    """Let cool flurries settle through the branches after a swirl of snow."""
    ice = ramp((0, 16, 72), (234, 248, 255))
    snow = [(height + .12 * math.sin(angle * 2), angle * 1.6, (index * 47 % 127) / 127)
            for index, (height, angle) in enumerate(height_angles(points))]

    def frame(elapsed):
        cycle = elapsed / SNOW_PERIOD
        turn = cycle * math.tau
        gust = .5 + .5 * math.cos(turn)
        for height, phase, scatter in snow:
            falling = (height * 2.8 + .58 * scatter + cycle * (6 + int(scatter * 3))) % 1
            flake = max(0, 1 - falling * 5.8)
            swirl = .60 + .40 * math.cos(phase - turn * 3)
            yield ice[int(3 * swirl + flake * swirl * (35 + gust * 25))]

    return frame


def gilded_ribbons(points):
    """Wrap the tree in climbing gold and copper ribbons over evergreen light."""
    gold = ramp((0, 48, 7), (255, 176, 0))
    copper = ramp((0, 48, 7), (255, 65, 0))
    phases = [angle - height * 10.5 for height, angle in height_angles(points)]

    def frame(elapsed):
        turn = elapsed * .95
        for phase in phases:
            crest = math.cos(phase + turn)
            strength = max(0, (abs(crest) - .65) / .35)
            ribbon = gold if crest > 0 else copper
            yield ribbon[int(63 * strength * strength)]

    return frame


def starburst(points):
    """Send expanding rings of jewel tones from three heights in the tree."""
    volume = centered_volume(points)
    colors = ((138, 0, 255), (0, 207, 255), (255, 0, 90))
    bursts = []
    for height, color in zip((.41, -.20, .12), colors):
        distances = [math.sqrt(x * x + (y - height) ** 2 + z * z) for x, y, z in volume]
        bursts.append((distances, ramp((9, 4, 20), color)[:48] + ramp(color, (255, 245, 216))[::4]))

    def frame(elapsed):
        cadence = 1.85
        radius = (elapsed % cadence) * .68
        distances, colors = bursts[int(elapsed / cadence) % len(bursts)]
        for distance in distances:
            gap = radius - distance
            rim = max(0, 1 - abs(gap) * 10)
            echo = max(0, 1 - abs(gap - .23) * 8) * .62
            yield colors[int(63 * max(rim, echo))]

    return frame


def koi_pond(points):
    """Two koi circle the branches above turquoise ripples."""
    bulbs = height_angles(points)
    pond = ramp((0, 9, 35), (0, 158, 152))
    koi = (ramp((102, 20, 0), (255, 118, 0)), ramp((221, 34, 0), (255, 247, 211)))

    def frame(elapsed):
        turn = math.tau * elapsed / 12
        fish = [(turn, .53 + .24 * math.sin(turn), koi[0]),
                (math.pi - turn, .51 + .25 * math.cos(turn), koi[1])]
        for height, angle in bulbs:
            water = (.5 + .5 * math.cos(height * 20 + 3 * angle - 3 * turn)) ** 3
            light = pond[int(63 * water)]
            for heading, depth, colors in fish:
                tail = (angle - heading + math.pi) % math.tau - math.pi
                bend = height - depth - .10 * math.sin(tail * 3 + turn)
                body = 1 - (tail / .67) ** 2 - (bend / .18) ** 2
                if body > 0:
                    light = colors[int(63 * body)]
            yield light

    return frame


def jellyfish(points):
    """Translucent bells rise while separate tentacles trail below."""
    bulbs = height_angles(points)
    bell_colors = ramp((0, 56, 115), (0, 255, 240))
    tentacle_colors = ramp((22, 0, 70), (147, 0, 255))

    def frame(elapsed):
        cycle = elapsed / 10
        jelly = []
        for offset in (0, .5):
            age = (cycle + offset) % 1
            height = .22 + age * .81
            heading = math.tau * (offset + .14 * math.sin(math.tau * (age + offset)))
            jelly.append((height, heading, min(1, age * 7, (1 - age) * 6)))
        for height, angle in bulbs:
            bell = tentacle = 0
            for head, heading, fade in jelly:
                across = (angle - heading + math.pi) % math.tau - math.pi
                below = head - height
                dome = abs(below - .20 * (across / .82) ** 2)
                bell = max(bell, fade * max(0, 1 - dome * 8) * max(0, 1 - abs(across) / .82))
                if .06 < below < .53:
                    wave = across + .19 * math.sin(below * 15 + cycle * math.tau * 3)
                    if abs(wave) < .66:
                        strand = max(0, 1 - abs((wave + .20) % .40 - .20) * 6)
                        tentacle = max(tentacle, fade * strand * (1 - below / .55))
            if bell > .04:
                yield bell_colors[int(63 * bell)]
            elif tentacle > .04:
                yield tentacle_colors[int(63 * tentacle)]
            else:
                yield (0, 0, 27)

    return frame


def solar_eclipse(points):
    """An amber corona follows a dark disc crossing a field of blue."""
    volume = centered_volume(points)
    corona = ramp((0, 10, 66), (255, 149, 0))

    def frame(elapsed):
        turn = math.tau * elapsed / 14
        sine, cosine = math.sin(turn), math.cos(turn)
        center = .66 * cosine
        for x, y, z in volume:
            across = x * cosine + z * sine - center
            vertical = y - .15 - .11 * sine
            radius = math.hypot(across, vertical)
            edge = .21 + .024 * math.cos(5 * math.atan2(vertical, across) + turn * 2)
            if radius < edge - .04:
                yield (1, 2, 10)
            else:
                rim = max(0, 1 - abs(radius - edge) / .125) ** 2
                yield corona[int(63 * rim)]

    return frame


def pinball(points):
    """Candy-colored lights bounce from branch to branch with short trails."""
    volume = centered_volume(points)
    balls = (ramp((20, 0, 38), (255, 0, 94)), ramp((0, 5, 36), (0, 223, 255)))

    def frame(elapsed):
        turn = math.tau * elapsed / 8
        locations = []
        for offset, colors in zip((0, math.pi), balls):
            for delay, strength in ((0, 1), (.28, .57), (.57, .28)):
                phase = turn + offset - delay
                locations.append((.32 * math.cos(phase * 2), -.39 + .78 * abs(math.cos(phase * 1.5)),
                                  .31 * math.sin(phase * 2), strength, colors))
        for x, y, z in volume:
            strongest, light = 0, (2, 0, 21)
            for px, py, pz, strength, colors in locations:
                reach = max(0, 1 - ((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) / .073)
                strength *= reach * reach
                if strength > strongest:
                    strongest, light = strength, colors[int(63 * strength)]
            yield light

    return frame


def gingerbread_village(points):
    """Warm windows flicker under snowy rooflines around the tree."""
    windows = ramp((66, 8, 0), (255, 160, 0))
    villages = []
    for height, angle in height_angles(points):
        row = min(2, int(height * 3))
        sector = (angle / math.tau * 6 + .5 * row) % 6
        x, y = (sector % 1 - .5) * 2, height * 3 - row
        roof = abs(y - (.84 - .28 * abs(x))) < .105
        window = .17 < abs(x) < .76 and .20 < y < .59
        villages.append((roof, window, int(sector) + row * 6, y))

    def frame(elapsed):
        turn = math.tau * elapsed / 9
        for roof, window, house, height in villages:
            if roof:
                yield (89, 150, 255)
            elif window:
                flicker = .68 + .24 * math.sin(turn * (3 + house % 3) + house * 1.74)
                yield windows[int(63 * flicker)]
            else:
                yield (int(38 + height * 22), 9, 5)

    return frame


def lighthouse(points):
    """A warm searchlight sweeps through blue fog and catches the treetop."""
    bulbs = height_angles(points)
    fog = ramp((0, 7, 51), (0, 77, 192))
    beam = ramp((90, 34, 0), (255, 190, 0))

    def frame(elapsed):
        turn = math.tau * elapsed / 8
        for height, angle in bulbs:
            mist = .5 + .5 * math.sin(3 * angle + height * 18 + turn * 2)
            beam_direction = angle - turn + .37 * (height - .5)
            focus = max(0, (math.cos(beam_direction) - .75) * 4) ** 2
            strength = max(focus, max(0, (height - .83) / .17) * (.5 + .5 * mist))
            yield beam[min(63, int(63 * strength))] if strength > .09 else fog[int(63 * mist)]

    return frame


def neon_equalizer(points):
    """Eight meter bars dance to a repeating rhythm around the tree."""
    palette = ((0, 212, 255), (0, 255, 56), (99, 0, 255), (255, 0, 129))
    meters = [(height, int((angle / math.tau * 8) % 8)) for height, angle in height_angles(points)]

    def frame(elapsed):
        turn = math.tau * elapsed / 8
        levels = [.14 + .76 * (.5 + .5 * math.sin(turn * 4 + bar * 1.3)) ** 2
                  * (.60 + .40 * math.cos(turn + bar * .66) ** 2) for bar in range(8)]
        for height, bar in meters:
            gap = levels[bar] - height
            if -.045 < gap < .065:
                yield (236, 250, 255)
            elif gap >= .065:
                yield scale(palette[bar % 4], .83 if height % .16 < .125 else .21)
            else:
                yield (6, 4, 24)

    return frame


def rainbow(_points):
    wheel = [tuple(int(channel * 255) for channel in colorsys.hsv_to_rgb(hue / 256, .94, .7)) for hue in range(256)]

    def frame(elapsed):
        shift = int(elapsed * 41)
        for index in range(PIXEL_COUNT):
            color = wheel[(index + shift) % 256]
            twinkle = (index * 73 + int(elapsed * 13) * 29) % 277
            yield (255, 249, 221) if twinkle == 0 else color
    return frame


EFFECTS = {
    "aurora_curtain": aurora_curtain,
    "comet_trails": comet_trails,
    "prism_rift": prism_rift,
    "lantern_bloom": lantern_bloom,
    "map_sweep": map_sweep,
    "disco": disco,
    "spiderman_webs": spiderman_webs,
    "snow_globe": snow_globe,
    "gilded_ribbons": gilded_ribbons,
    "starburst": starburst,
    "koi_pond": koi_pond,
    "jellyfish": jellyfish,
    "solar_eclipse": solar_eclipse,
    "pinball": pinball,
    "gingerbread_village": gingerbread_village,
    "lighthouse": lighthouse,
    "neon_equalizer": neon_equalizer,
    "rainbow": rainbow,
}

PERIODS = {
    "aurora_curtain": AURORA_PERIOD,
    "comet_trails": COMET_PERIOD,
    "prism_rift": PRISM_PERIOD,
    "lantern_bloom": 6 * 2.1,
    "map_sweep": 9,
    "disco": 12,
    "spiderman_webs": 6 * 2.65,
    "snow_globe": SNOW_PERIOD,
    "gilded_ribbons": math.tau / .95,
    "starburst": 3 * 1.85,
    "koi_pond": 12,
    "jellyfish": 10,
    "solar_eclipse": 14,
    "pinball": 8,
    "gingerbread_village": 9,
    "lighthouse": 8,
    "neon_equalizer": 8,
    "rainbow": 256 / 41,
}


def pack_frame(colors):
    return b"".join(map(bytes, colors)).translate(BRIGHTNESS)


def clip_key(effect, points):
    """Tie packed frames to this renderer, frame rate, and the exact physical map."""
    renderer = Path(__file__).read_bytes().replace(b"\r\n", b"\n")
    source = json.dumps((effect, PIXEL_COUNT, FRAME_TIME, points), separators=(",", ":"))
    return hashlib.sha256(renderer + source.encode("utf-8")).digest()


def bake_clip(effect, points, folder):
    frame = EFFECTS[effect](points)
    period = PERIODS[effect]
    count = round(period / FRAME_TIME)
    frames = (pack_frame(frame(index * period / count)) for index in range(count))
    write_clip(folder / (effect + ".rgb"), clip_key(effect, points), frames)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=EFFECTS)
    parser.add_argument("--positions", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--preview-frame", type=float, metavar="SECONDS", help="Print one RGB frame as JSON without GPIO.")
    mode.add_argument("--bake-dir", type=Path, help="Save packed frame loops for one effect or all effects without GPIO.")
    args = parser.parse_args()
    if not args.effect and not args.bake_dir:
        parser.error("choose an effect or use --bake-dir to bake every effect")
    points = read_positions(args.positions) if args.effect != "rainbow" else []
    if args.bake_dir:
        for name in (args.effect,) if args.effect else EFFECTS:
            bake_clip(name, [] if name == "rainbow" else points, args.bake_dir)
        return
    if args.preview_frame is not None:
        frame = EFFECTS[args.effect](points)
        print(json.dumps(list(frame(args.preview_frame))))
        return

    clip = open_clip(CLIP_DIR / (args.effect + ".rgb"), clip_key(args.effect, points))
    if clip:
        with clip[0]:
            play(clip=clip)
    else:
        frame = EFFECTS[args.effect](points)
        play(render=lambda elapsed: pack_frame(frame(elapsed)))


if __name__ == "__main__":
    main()
