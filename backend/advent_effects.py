"""Render the scheduled 2026 Advent light effects on either tree."""

import argparse
from hashlib import sha256
import json
from math import atan2, cos, floor, pi, sin, tau
from pathlib import Path
from random import Random

from frame_clips import FRAME_TIME, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import blend, height_angles, pack_frame, scale

CLIPS = Path(__file__).resolve().parent / "advent_frames"
PERIODS = {
    "advent_fireplace": 12,
    "advent_northern_lights": 20,
    "advent_windy_day": 16,
    "advent_icicle_drip": 6,
    "advent_sugarplum_waltz": 12,
    "advent_peppermint_pinwheel": 9,
    "advent_candlelight_choir": 12,
    "advent_christmas_express": 8,
    "advent_frost_bloom": 18,
    "advent_ornament_box": 12,
    "advent_star_topper": 12,
    "advent_barbie_dream_house": 16,
    "advent_stained_glass": 22,
    "advent_jingle_bells": 12,
    "advent_winter_solstice": 24,
    "advent_toy_workshop": 14,
    "advent_santas_sleigh": 18,
    "advent_christmas_sparkle": 30,
    "advent_christmas_morning": 42,
}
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


def band(distance, width):
    return bound(1 - abs(distance) / width)


def ease(value):
    progress = bound(value)
    return progress * progress * (3 - 2 * progress)


def bulb_phase(index):
    return tau * (index * 389 % 997 / 997)


def palette(colors):
    return tuple(map(bytes.fromhex, colors.split()))


def strand_coordinates(points):
    """Use the same center and height as the browser's tree preview."""
    center_x = sum(x for x, _, _ in points) / len(points)
    center_z = sum(z for _, _, z in points) / len(points)
    base = min(y for _, y, _ in points)
    span = max(y for _, y, _ in points) - base or 1
    return [((y - base) / span, atan2(z - center_z, x - center_x)) for x, y, z in points]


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


def icicle_drip(points):
    night, ice, white = palette("041025 48bfff e5faff")
    icicles = []
    for height, angle in strand_coordinates(points):
        column = angle * 6 / tau
        icicle = floor(column + .5)
        center = band(column - icicle, .38)
        hanging = center * bound((height - .56 - .09 * cos(icicle * tau / 6)) * 3.6)
        icicles.append((height, center, icicle % 6 * .29, blend(night, ice, .76 * hanging)))

    def frame(elapsed):
        cycle = elapsed / PERIODS["advent_icicle_drip"]
        for height, center, offset, background in icicles:
            drip = (cycle + offset) % 1
            trail = height - (1.06 - 1.20 * drip)
            drop = center * band(trail, .15 if trail > 0 else .055) * min(1, drip * 9, (1 - drip) * 10)
            yield blend(background, white, drop)
    return frame


def sugarplum_waltz(points):
    plum, pink, mint = palette("220939 f066ca a0ffe4")
    coordinates = strand_coordinates(points)

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_sugarplum_waltz"]
        rise = .5 + .29 * sin(turn)
        for height, angle in coordinates:
            alignment = cos(angle - turn)
            if alignment > 0:
                yield blend(plum, pink, alignment ** 4 * band(height - rise, .36))
            else:
                yield blend(plum, mint, alignment ** 4 * band(height - (1 - rise), .36))
    return frame


def peppermint_pinwheel(points):
    shadow, red, cream = palette("4d0a1c ff254c fff1dc")
    spokes = [3 * angle + 5.5 * height ** 2 for height, angle in strand_coordinates(points)]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_peppermint_pinwheel"]
        for phase in spokes:
            spoke = cos(phase - turn)
            yield blend(shadow, cream if spoke > 0 else red, .26 + .74 * abs(spoke) ** .65)
    return frame


def candlelight_choir(points):
    dark, amber, flame = palette("190b06 ee7722 ffdf9b")
    candles = []
    for height, angle in strand_coordinates(points):
        row = floor(height * 4)
        column = angle * 7 / tau + .5 * row
        candle = floor(column + .5)
        wick = band(column - candle, .46)
        rise = height * 4 - row
        glow = wick * band(rise - .45, .45)
        tip = wick * band(rise - .63, .24)
        candles.append((glow, tip, candle * tau * 2 / 7 + row * 1.84))

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_candlelight_choir"]
        for glow, tip, phase in candles:
            flicker = .72 + .18 * wave(7 * turn + phase) + .10 * wave(13 * turn - 2 * phase)
            yield blend(blend(dark, amber, glow * flicker), flame, tip * flicker)
    return frame


def christmas_express(points):
    pine, red, gold, green = palette("092b24 e43e4b ffc871 59d884")
    tracks = []
    for height, angle in strand_coordinates(points):
        track = height - (.31 + .075 * sin(angle))
        rails = .22 * max(band(track - .10, .048), band(track + .10, .048))
        tracks.append((angle, blend(pine, gold, rails), band(track - .02, .10),
                       band(track - .03, .19), band(track, .16)))

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_christmas_express"]
        for angle, background, lamp_width, engine_width, coach_width in tracks:
            distance = (turn - angle) % tau
            if distance >= 2.09:
                yield background
                continue
            lamp = band(distance - .22, .19) * lamp_width
            engine = band(distance - .55, .29) * engine_width
            coaches = max(band(distance - 1.17, .28), band(distance - 1.81, .28)) * coach_width
            yield blend(blend(blend(background, red, engine), green, coaches), gold, lamp)
    return frame


def frost_bloom(points):
    night, blue, frost = palette("081938 2a8fd5 c7ffff")
    patterns = [(height, wave(6 * angle + 15 * height) ** 5, wave(6 * angle - 25 * height) ** 8)
                for height, angle in strand_coordinates(points)]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_frost_bloom"]
        front = -.14 + 1.48 * (.5 - .5 * cos(turn)) ** .72
        for height, branches, crystals in patterns:
            growth = bound((front - height + .15 * branches) * 5)
            light = blend(night, blue, growth * (.36 + .56 * branches))
            yield blend(light, frost, growth * max(.84 * branches, .36 * crystals))
    return frame


def ornament_box(points):
    pine, *ornaments = palette("0a2919 ff3963 45e0cf a686ff ffbb47")
    bulbs = []
    for index, (height, angle) in enumerate(strand_coordinates(points)):
        row = floor(height * 6)
        column = (angle / tau + row / 18) % 1 * 9
        sector = floor(column)
        group = (row * 3 + sector * 5) % len(ornaments)
        shape = band(column - sector - .5, .48) * band(height * 6 - row - .5, .48)
        bulbs.append((group, shape, index * 2.39996))

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_ornament_box"]
        glows = [.34 + .66 * wave(turn - group * tau / 4) ** 3 for group in range(len(ornaments))]
        for group, shape, phase in bulbs:
            glint = .16 * wave(3 * turn + phase) ** 8
            brightness = bound(bound(1.35 * shape) * glows[group] + glint * (1 - shape))
            yield blend(pine, ornaments[group], brightness)
    return frame


def star_topper(points):
    night, gold, white = palette("1e1042 ffd05a fff5da")
    coordinates = strand_coordinates(points)

    def frame(elapsed):
        time = elapsed % PERIODS["advent_star_topper"]
        pulse = time * .15
        flare = .33 + .67 * band(time - 1.55, 1.25)
        for height, angle in coordinates:
            rings = max(band(height - 1.20 + pulse, .074), .80 * band(height - 1.43 + pulse, .082),
                        .59 * band(height - 1.66 + pulse, .09))
            tip = bound((height - .81) / .17) * flare
            shimmer = .78 + .22 * wave(5 * angle + tau * time / 4)
            yield blend(blend(night, gold, rings * shimmer), white, tip)
    return frame


def barbie_dream_house(points):
    berry, hot_pink, bubblegum, pearl = palette("720044 fa1696 ff70c6 fff0fa")
    bulbs = [(25 * height + .45 * sin(3 * angle), 2 * angle - 12 * height, bulb_phase(index))
             for index, (height, angle) in enumerate(strand_coordinates(points))]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_barbie_dream_house"]
        for level, spiral, seed in bulbs:
            floor_light = wave(level - 4 * turn) ** 2
            runway = wave(spiral + 5 * turn) ** 5
            glitter = .83 * wave(8 * turn + seed) ** 15 + .46 * runway * wave(13 * turn - 3 * seed) ** 10
            pink = blend(berry, hot_pink, .58 + .39 * floor_light)
            yield blend(blend(pink, bubblegum, .76 * runway), pearl, bound(glitter))
    return frame


def stained_glass(points):
    lead, *glass, gold = palette("190c29 cc2859 19af91 435bff a044dc ffd783")
    panes = []
    for height, angle in strand_coordinates(points):
        around = (angle / tau) % 1 * 6
        diagonal, cross = 5 * height + around, 5 * height - around
        pane = (floor(diagonal) + 3 * floor(cross)) % len(glass)
        edge = min(band(diagonal % 1 - .5, .5), band(cross % 1 - .5, .5))
        panes.append((angle + 1.2 * height, glass[pane], ease(edge * 5)))

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_stained_glass"]
        for phase, glass_color, edge in panes:
            sun = wave(phase - turn) ** 3
            pane = blend(lead, glass_color, .54 + .46 * sun)
            yield blend(blend(lead, gold, .24 + .33 * sun), pane, edge)
    return frame


def jingle_bells(points):
    night, bronze, gold, cream = palette("170e30 c26a24 ffd058 fff3c1")
    bells = []
    for height, angle in strand_coordinates(points):
        level = min(2, floor(height * 3))
        distance = height - (.17 + level / 3)
        bells.append((level, distance, angle - 1.7 * level, band(distance, .16), band(distance + .085, .05)))

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_jingle_bells"]
        swings = []
        for level in range(3):
            strike = 2 * turn - 2.2 * level
            swings.append((.72 * sin(strike), .16 * wave(strike - 1.4), wave(strike)))
        for level, distance, angle, body, tongue in bells:
            swing, ripple, strike = swings[level]
            shell = body * abs(cos(angle - swing)) ** 3
            ring = band(abs(distance) - ripple, .065) * strike ** 3
            clapper = tongue * shell * strike ** 5
            brass = blend(night, bronze, .18 + .68 * shell)
            yield blend(blend(brass, gold, bound(.54 * shell + .64 * ring)), cream, .9 * clapper)
    return frame


def winter_solstice(points):
    night, ice, violet, amber, light = palette("070e34 285f9d b754ab ffb75d fff0bf")
    coordinates = strand_coordinates(points)

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_winter_solstice"]
        for height, angle in coordinates:
            horizon = height - .27 - .07 * cos(angle + turn)
            sun = wave(angle - turn) ** 8
            sunset = band(horizon, .19) * (.35 + .65 * sun)
            halo = band(horizon, .12) * sun
            sky = blend(night, ice, .18 + .38 * wave(2 * angle + 6 * height + turn))
            yield blend(blend(blend(sky, violet, sunset), amber, halo), light, .85 * halo ** 3)
    return frame


def toy_workshop(points):
    pine, *wrapping, paper = palette("14281a ff4e3c 36d789 46a6ff ffbf48 fff0ba")
    gold = wrapping[-1]
    shelves = []
    for height, angle in strand_coordinates(points):
        upper = height >= .5
        track = band(height - (.66 if upper else .27), .19)
        lamps = wave(6 * angle) ** 6 * band(height - .89, .14)
        shelves.append((upper, angle / tau * 8 + .5 * upper, track, lamps))

    def frame(elapsed):
        cycle = elapsed / PERIODS["advent_toy_workshop"]
        lamp_light = .64 + .36 * wave(tau * 5 * cycle)
        for upper, offset, track, lamps in shelves:
            position = (offset + (-8 if upper else 8) * cycle) % 8
            center = position % 1 - .5
            parcel = band(center, .37) * track
            ribbon = band(center, .105) * track
            gift = wrapping[(floor(position) + 2 * upper) % len(wrapping)]
            light = blend(pine, gold, .28 * track + .61 * lamps * lamp_light)
            yield blend(blend(light, gift, ease(1.6 * parcel)), paper, ribbon)
    return frame


def santas_sleigh(points):
    night, gold, cream, red, green = palette("101c45 dfa044 ffe6a0 e42b40 4edc96")
    route = [(angle, height - .65 - .18 * sin(angle - .65), bulb_phase(index))
             for index, (height, angle) in enumerate(strand_coordinates(points))]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_santas_sleigh"]
        for angle, rise, seed in route:
            trail = (turn - angle) % tau
            runners = max(band(trail - .50, .25), band(trail - 1.10, .25), band(trail - 1.70, .25))
            harness = runners * band(abs(rise) - .064, .10)
            sleigh = band(trail - 2.42, .57) * band(rise + .045, .18)
            lantern = band(trail - 2.82, .23) * band(rise - .04, .12)
            sky = blend(night, cream, .27 * wave(3 * turn + seed) ** 9)
            yield blend(blend(blend(sky, blend(gold, cream, harness), harness), red, sleigh), green, lantern)
    return frame


def christmas_sparkle(points):
    ember, amber, champagne, ivory = palette("321508 b75819 ffd27c fff2d6")
    bulbs = [(2 * angle + 14 * height, bulb_phase(index), angle, height)
             for index, (height, angle) in enumerate(strand_coordinates(points))]

    def frame(elapsed):
        turn = tau * elapsed / PERIODS["advent_christmas_sparkle"]
        for spiral, seed, angle, height in bulbs:
            glow = wave(seed + 7 * turn)
            garland = wave(spiral - 2 * turn) ** 4
            shimmer = .72 * glow ** 3 + .22 * wave(11 * turn - 2 * seed + angle) ** 5
            glint = .86 * wave(13 * turn + seed + 2 * height) ** 22
            warm = blend(ember, amber, .60 + .35 * glow)
            yield blend(blend(warm, champagne, bound(shimmer + .31 * garland)), ivory, glint)
    return frame


def christmas_morning(points):
    night, sunrise, gold, ruby, emerald, ivory = palette("170c20 ff8944 ffe2a0 df233a 21ab6c fff5d8")
    branches = []
    for index, (height, angle) in enumerate(strand_coordinates(points)):
        ornaments = wave(5 * angle + 18 * height)
        gifts = blend(ruby, emerald, ease(2.6 * ornaments - .8))
        branches.append((height, angle, bulb_phase(index), gifts, ease((height - .82) / .17), .32 * band(height, .43)))

    def frame(elapsed):
        period = PERIODS["advent_christmas_morning"]
        time = elapsed % period
        turn = tau * time / period
        dawn = ease((time - 1) / 12) * 1.23 - .15
        reveal = ease((time - 11) / 10)
        dusk = ease((period - time) / 7)
        crown_glow = ease((time - 10) / 5) * (.75 + .25 * wave(5 * turn))
        for height, angle, seed, gifts, crown, hearth in branches:
            light = ease((dawn - height + .16) / .34)
            ribbon = band(height - (1.34 - 1.45 * reveal + .12 * sin(2 * angle - 4 * turn)), .18)
            twinkle = wave(12 * turn + seed) ** 9
            pre_dawn = blend(night, sunrise, .16 + hearth * wave(8 * turn + seed) ** 3)
            morning = blend(pre_dawn, blend(sunrise, gold, light), light)
            tree = blend(morning, gifts, reveal * (.46 + .37 * wave(seed + 4 * turn)))
            starlight = bound(crown * crown_glow + .31 * reveal * twinkle)
            finale = blend(blend(tree, gold, .70 * reveal * ribbon), ivory, starlight)
            yield blend(pre_dawn, finale, dusk)
    return frame


SPATIAL = {
    "advent_fireplace": fireplace,
    "advent_northern_lights": northern_lights,
    "advent_windy_day": windy_day,
    "advent_icicle_drip": icicle_drip,
    "advent_sugarplum_waltz": sugarplum_waltz,
    "advent_peppermint_pinwheel": peppermint_pinwheel,
    "advent_candlelight_choir": candlelight_choir,
    "advent_christmas_express": christmas_express,
    "advent_frost_bloom": frost_bloom,
    "advent_ornament_box": ornament_box,
    "advent_star_topper": star_topper,
    "advent_barbie_dream_house": barbie_dream_house,
    "advent_stained_glass": stained_glass,
    "advent_jingle_bells": jingle_bells,
    "advent_winter_solstice": winter_solstice,
    "advent_toy_workshop": toy_workshop,
    "advent_santas_sleigh": santas_sleigh,
    "advent_christmas_sparkle": christmas_sparkle,
    "advent_christmas_morning": christmas_morning,
}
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
