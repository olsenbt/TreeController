"""The Gathering's live, map-aware lightsaber renderer."""

import argparse
import json
from math import atan2, cos, hypot, pi, sin, sqrt
from pathlib import Path
from time import monotonic

from frame_clips import play
from led_map import read_positions

SCRIPT = "advent_gathering"
CRYSTALS = {
    "blue": (48, 121, 255), "green": (43, 255, 112), "red": (255, 32, 53),
    "purple": (173, 71, 255), "yellow": (255, 210, 44), "white": (222, 239, 255),
    "cyan": (52, 250, 244), "orange": (255, 113, 37), "black": (31, 37, 53),
}
BLADES = ("single", "double", "crossguard", "dual")
GESTURES = ("horizontal", "vertical", "thrust", "block")
FORCE = {
    "push": 1.25, "pull": 1.45, "lightning": 1.45, "heal": 2.0, "stasis": 1.8,
    "choke": 1.7, "repulse": 1.5, "meditation": 5.0,
}
SEQUENCES = {
    "bleed": 3.2, "purify": 3.2, "order66": 6, "sunset": 10, "highground": 8,
    "deathstar": 4, "hyperspace": 6, "lifeday": 10,
}
DEFAULT = {"crystal": "blue", "secondary": "cyan", "blade": "single", "parts": [0, 0, 0, 0, 0]}
WHITE = (245, 250, 255)
GOLD = (255, 159, 41)


def player(config=None):
    return {"config": config or DEFAULT, "active": False, "changed": None, "upright": 0}


def clamp(value):
    return min(1, max(0, value))


def wave(phase):
    return .5 + .5 * sin(phase)


def ridge(distance, width):
    return max(0, 1 - abs(distance) / width) ** 2


def color_mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def coordinates(points):
    center_x = sum(x for x, _, _ in points) / len(points)
    center_z = sum(z for _, _, z in points) / len(points)
    low_y = min(y for _, y, _ in points)
    span = max(y for _, y, _ in points) - low_y or 1
    for i, (x, y, z) in enumerate(points):
        x, y, z = (x - center_x) / span, (y - low_y) / span, (z - center_z) / span
        yield x, y, z, hypot(x, z), atan2(z, x), sqrt(x * x + z * z + (y - .48) ** 2), i * 2.39996


def crystal_current(crystal, phase, y, t, grain):
    if crystal == "green":
        return wave(phase + 10 * y - 3 * t + sin(phase * 2 + t))
    if crystal == "red":
        return wave(2 * phase + 15 * y - 5 * t + 1.6 * sin(grain + 9 * t))
    if crystal == "purple":
        return max(wave(phase + 11 * y - 3 * t), wave(-phase + 8 * y - 2 * t) ** 3)
    if crystal == "yellow":
        return wave(18 * y - 4 * t + cos(phase)) ** 3
    if crystal == "white":
        return .44 + .56 * wave(grain + 4 * t + 5 * y) ** 8
    if crystal == "cyan":
        return wave(3 * phase - 14 * y + 2 * t)
    if crystal == "orange":
        return wave(2 * phase + 9 * y - 5 * t + 1.4 * sin(7 * y + 4 * t))
    if crystal == "black":
        return wave(2 * phase + 11 * y - 2 * t) ** 9
    return .28 + .72 * wave(7 * y - 2 * t)


def saber(config, active, age, upright, p, t):
    x, y, z, radius, phase, _, grain = p
    crystal = config["crystal"]
    color = CRYSTALS[crystal]
    blade = config["blade"]
    emitter, sleeve, switch, grip, pommel = config["parts"]
    time = t * (1 + .11 * grip)
    flow = crystal_current(crystal, phase + .5 * sleeve, y, time, grain)
    if crystal == "purple":
        color = color_mix(color, (255, 61, 171), .66 * wave(2 * phase - 3 * y + time))
    if blade == "dual":
        strand = wave(phase + 11 * y - 3 * time)
        color = color_mix(color, CRYSTALS[config["secondary"]], strand ** 2)
    resonance = .025 + .068 * wave(2.4 * t) ** 2 + .035 * flow
    if not active and (age is None or age > .8):
        return color, resonance, 0

    rise = clamp((age or 0) / (.70 + .09 * switch))
    progress = rise if active else 1 - clamp(age / .8)
    height = abs(y - .5) * 2 if blade == "double" else y
    front = ridge(height - progress, .17) * (1 - rise ** 5 if active else .74)
    helix = phase + (9 + 1.1 * sleeve) * y - (2.5 + .5 * grip) * t
    width = .12 + .022 * emitter
    if blade == "dual":
        near = min(hypot(x - .18 * cos(helix - phase), z + .18 * sin(helix - phase)),
                   hypot(x + .18 * cos(helix - phase), z - .18 * sin(helix - phase)))
    elif blade == "crossguard":
        vent = max(ridge(y - .26, .15) * ridge(z, .20) * clamp(abs(x) * 6), 0)
        near = min(radius, width * (1 - vent))
        front = max(front, vent * ridge(progress - .30, .17))
    else:
        near = radius

    lit = clamp((progress - height) * 9 + .23)
    if crystal == "black":
        core = max(ridge(near - width, .12) * .58, flow * .50)
    else:
        core = ridge(near, width) * (.26 + .06 * pommel)
    if blade == "double":
        flow = max(flow * .70, wave(2 * phase + (1 if y > .5 else -1) * (12 * y - 3.8 * time)) ** 4)
    lift = upright * wave(y * 15 - 5 * t) ** 4
    power = lit * (.27 + .47 * flow + .12 * wave(helix) ** 3 + .14 * lift)
    if not active:
        power *= progress
    warmup = ridge(progress - .12, .14) * ridge(y, .24) if active else 0
    return color, max(resonance, power, .78 * front, .52 * warmup), clamp(core * lit + .86 * front + .36 * warmup)


def gesture(event, p, age):
    x, y, z, radius, _, distance, grain = p
    kind, slot, direction, strength = (event[key] for key in ("kind", "slot", "direction", "strength"))
    origin = (-.32 if slot == 0 else .32) if event["duel"] else 0
    width = .13 + .15 * strength
    progress = age * (1.05 + .65 * strength)
    if kind == "horizontal":
        travel = (x - origin) * ((1 if slot == 0 else -1) if event["duel"] else direction)
        gap = travel + (.05 if event["duel"] else .58) + .15 * (y - .51) - .13 * z - progress
    elif kind == "vertical":
        if event["duel"]:
            gap = (x - origin) * (1 if slot == 0 else -1) + .05 + direction * .76 * (y - .51) - progress
        else:
            gap = (y if direction > 0 else 1 - y) + .26 * x + .06 - progress
    elif kind == "thrust":
        gap = (hypot(x - origin, y - .51, z) + .05 if event["duel"] else distance) - progress
    elif kind == "block":
        return .68 * ridge(x - origin, .19) * clamp(1 - age / .72), WHITE, .58
    else:
        gap = hypot(x - event["impact"], y - .51, z) - age * 1.37
        hit = max(ridge(gap, .17), ridge(gap + .23, .11) * wave(grain + age * 14) ** 3)
        return hit * clamp(1 - age / .95), GOLD, .85 * hit
    hot = ridge(gap, width)
    trail = ridge(gap + .11, width + .16)
    power = max(hot, trail * (.42 + .44 * strength)) * clamp(1 - age / 1.28)
    return power, CRYSTALS[event["crystal"]], hot * (.66 + .33 * strength)


def force(kind, p, age):
    x, y, z, radius, angle, distance, grain = p
    fade = clamp((FORCE[kind] - age) * 2)
    if kind == "push":
        power, color, core = ridge(distance - 1.13 * age, .19), (80, 180, 255), .6
    elif kind == "pull":
        spiral = wave(3 * angle + 11 * distance + 10 * age) ** 3
        power, color, core = ridge(distance - (.82 - .62 * age), .24) * (.35 + .65 * spiral), (162, 109, 255), .45
    elif kind == "lightning":
        fork = sin(3 * angle - 12 * y + 2 * sin(8 * y + 4 * age) + 8 * age)
        power = ridge(fork, .63) * ridge(y - (.95 - .55 * age), .57) * (.58 + .42 * wave(grain + age * 17))
        color, core = (121, 105, 255), .86
    elif kind == "heal":
        power, color, core = ridge(y - .66 * age, .39), color_mix((49, 255, 140), GOLD, wave(angle + 7 * y)), .4
    elif kind == "choke":
        power, color, core = ridge(distance - (.65 - .25 * age), .16) * (.62 + .38 * wave(4 * angle + age * 7)), (255, 24, 20), .18
    elif kind == "repulse":
        power = max(ridge(distance - age * 1.45, .24), .65 * ridge(distance - (age - .24) * 1.18, .18))
        color, core = (156, 221, 255), .9
    else:
        power, color, core = (.25 + .60 * wave(y * 9 - 3 * age)) * clamp(age * 2), (62, 154, 255), .46
    return power * fade, color, core


def sequence(kind, p, age):
    x, y, z, radius, angle, distance, grain = p
    if kind == "bleed" or kind == "purify":
        color = CRYSTALS["red" if kind == "bleed" else "white"]
        front = y - age / 2.45 + .16 * sin(angle * 3 + 11 * y)
        return .32 * clamp(-front * 6) + .62 * ridge(front, .21), color, .71 * ridge(front, .14)
    if kind == "order66":
        edge = y - age / 4.5 + .15 * wave(4 * angle - age)
        color = CRYSTALS["red" if edge < 0 else "blue" if sin(angle) > 0 else "green"]
        return .3 + .45 * ridge(edge, .22), color, .32
    if kind == "sunset":
        sun = max(ridge(hypot(x + .24, y - .34), .14), ridge(hypot(x - .21, y - .45), .12))
        return .24 + .67 * sun, color_mix((226, 45, 68), (255, 177, 56), clamp(1 - y + sun)), sun * .55
    if kind == "highground":
        return clamp((y - .46) * 7) * (.32 + .56 * ridge(y - .56, .23 + .08 * wave(age))), CRYSTALS["blue"], .48
    if kind == "deathstar":
        spoke = ridge(sin(angle * 3 + y * 5), .47) * ridge(y - .63, .45) * ridge(radius - (.60 - age * .42), .28)
        beam = ridge(y - .63, .13) * ridge(z, .19) * ridge(x - (age - 1.55) * .7, .34) if age >= 1.55 else 0
        return max(spoke, beam), CRYSTALS["green"], max(.30 * spoke, .93 * beam)
    if kind == "hyperspace":
        star = ridge((grain * 13 + y - .16 * age ** 2) % 1 - .5, .09 + .018 * age)
        return .08 + .92 * star, CRYSTALS["blue"], .9 * star
    color = (CRYSTALS["red"], CRYSTALS["green"], GOLD)[int((y * 9 + angle / pi + age * .48) % 3)]
    return .26 + .48 * wave(14 * y + angle - age) ** 3, color, .28


def renderer(points, path):
    mapped = tuple(coordinates(points))
    state = {"players": [player(), player()], "events": [], "duel": False, "display_slot": 0}
    modified = None

    def frame(_elapsed):
        nonlocal state, modified
        try:
            timestamp = path.stat().st_mtime_ns
            if modified != timestamp:
                state = json.loads(path.read_text(encoding="utf-8"))
                modified = timestamp
        except FileNotFoundError:
            pass

        now = monotonic()
        frozen = max((event["time"] for event in state["events"]
                      if event["kind"] == "stasis" and 0 <= now - event["time"] < FORCE["stasis"]), default=now)
        events = []
        for event in state["events"]:
            kind = event["kind"]
            if kind == "stasis":
                continue
            age = frozen - event["time"]
            limit = FORCE.get(kind, SEQUENCES.get(kind, 1.28))
            if 0 <= age < limit:
                effect = force if kind in FORCE else sequence if kind in SEQUENCES else None
                events.append((event, effect, age, limit))
        duel = state["duel"]
        displayed = state["players"] if duel else (state["players"][state["display_slot"]],)
        sabers = [(entry["config"], entry["active"], None if entry["changed"] is None else max(0, frozen - entry["changed"]),
                   clamp(entry["upright"] - frozen)) for entry in displayed]
        t = frozen % 10000
        pixels = bytearray()
        for p in mapped:
            base = [0., 0., 0.]
            for slot, values in enumerate(sabers):
                color, strength, core = saber(*values, p, t)
                split = clamp(.5 + p[0] * (3 if slot else -3)) if duel else 1
                for i in range(3):
                    base[i] += (color[i] + (WHITE[i] - color[i]) * core) * strength * split
            for event, effect, age, limit in events:
                if effect:
                    power, color, core = effect(event["kind"], p, age)
                    if effect is sequence:
                        veil = min(1, age * 3, (limit - age) * 1.65)
                        base = [value * (1 - .86 * veil) for value in base]
                        power *= veil
                else:
                    power, color, core = gesture(event, p, age)
                for i in range(3):
                    base[i] = min(255, base[i] + (color[i] + (WHITE[i] - color[i]) * core) * power)
            pixels.extend(int(min(255, value) * .28) for value in base)
        return bytes(pixels)

    return frame


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("state", type=Path)
    parser.add_argument("--positions", type=Path)
    args = parser.parse_args()
    play(render=renderer(read_positions(args.positions), args.state))


if __name__ == "__main__":
    main()
