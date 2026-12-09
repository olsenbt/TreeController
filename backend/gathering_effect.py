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
    "blue": (35, 123, 255), "green": (50, 230, 93), "red": (255, 23, 56),
    "purple": (165, 74, 255), "yellow": (255, 216, 61), "white": (234, 245, 255),
    "cyan": (32, 229, 240), "orange": (255, 129, 38), "magenta": (240, 68, 201), "black": (21, 26, 37),
}
BLADES = ("single", "double", "crossguard", "dual", "shoto")
GESTURES = ("horizontal", "vertical", "diagonal", "thrust", "block")
FORCE = {
    "push": 1.25, "pull": 1.45, "lightning": 1.45, "heal": 2.0, "stasis": 1.8,
    "choke": 1.7, "repulse": 1.5, "meditation": 5.0,
}
SEQUENCES = {
    "bleed": 3.2, "purify": 3.2, "order66": 6, "sunset": 10, "highground": 8,
    "deathstar": 4, "hyperspace": 6, "lifeday": 10,
}
TRANSIENTS = {"preview": .94, "confirm": 1.2, "part": .88, "assemble": 1.32, "victory": 3.1}
SETTINGS = dict(length=.55, width=.5, stability=.56, intensity=.55, tint=.48)
DISPLAY = dict(style="living", brightness=.76, speed=.42, intensity=.55, particles=.35, stability=.65, frequency=.24, reduced=True)
STYLES = ("living", "resonance", "meditation", "guardian", "unstable", "duality", "showcase")
SIGNATURES = ("anakin", "obiwan", "luke", "vader", "maul", "mace", "dooku", "yoda", "quigon", "ahsoka", "kylo", "rey",
              "darksaber", "cal", "sidious", "ventress")
DEFAULT = dict(crystal="blue", secondary="cyan", blade="single", family=0, parts=[0] * 8, secondaryParts=[2] * 8,
               settings=SETTINGS, secondarySettings=SETTINGS, signature="")
WHITE = (245, 250, 255)
GOLD = (255, 159, 41)


def player(config=None):
    return dict(config=config or DEFAULT, active=False, changed=None, upright=0, orientation=0, ceremony=False, fitted=0)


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
    if crystal == "magenta":
        return .64 * wave(4 * phase - 9 * y + 3 * t) + .36 * wave(7 * y + 1.3 * sin(t * 3))
    if crystal == "black":
        return wave(2 * phase + 11 * y - 2 * t) ** 9
    return .28 + .72 * wave(7 * y - 2 * t)


def saber(config, active, age, upright, orientation, ceremony, fitted, display, p, t):
    x, y, z, radius, phase, _, grain = p
    crystal = config["crystal"]
    color = CRYSTALS[crystal]
    blade = config["blade"]
    emitter, sleeve, switch, grip, pommel, assembly, _, _ = config["parts"]
    settings = config["settings"]
    time = t * (1 + .11 * grip) * (1 if display is None else .35 + display["speed"] * 1.65)
    drift = .14 * sin(12 * radius + 8 * y - time * .97) + .19 * sin(5 * x - 6 * z + time * .74)
    phase += orientation + drift * (1.4 - settings["stability"])
    flow = crystal_current(crystal, phase + .5 * sleeve, y, time, grain)
    family = config["family"]
    if family == 1:
        flow *= .66 + .34 * wave(phase * 3 + 10 * y - time * 4.6)
    elif family == 2:
        flow = .55 * flow + .45 * wave(3 * phase + 4 * y - time * 1.45 + 2.6 * drift)
    elif family == 3:
        flow = max(flow * .78, wave(6 * phase + 13 * y - 2 * time) ** 6)
    elif family == 4:
        flow = max(flow * .79, wave(14 * y - 6 * time + phase) ** 8)
    if assembly in (1, 4):
        flow *= 1 - .18 * (1 - settings["stability"]) * wave(12 * y + phase * 4 - time * 8)
    signature = config["signature"]
    if signature == "vader":
        flow *= .44 + .50 * wave(2.0 * time - y * 4)
    elif signature in {"rey", "obiwan"}:
        flow = max(.54 * flow, wave(y * (15 if signature == "rey" else 7) - 2.8 * time) ** 4)
    elif signature == "sidious":
        color = color_mix(color, CRYSTALS["purple"], wave(5 * phase - 14 * y + 9 * time) ** 6)
    if crystal == "purple":
        color = color_mix(color, (255, 61, 171), .66 * wave(2 * phase - 3 * y + time))
        if signature == "mace":
            color = color_mix(color, WHITE, .56 * wave(phase + 11 * y - time) ** 6)
    color = color_mix(color, WHITE, .22 * settings["tint"]) if crystal != "black" else color
    if blade == "dual":
        strand = wave(phase + 11 * y - 3 * time)
        second = config["secondarySettings"]
        secondary = color_mix(CRYSTALS[config["secondary"]], WHITE, .22 * second["tint"])
        color = color_mix(color, secondary, strand ** (1.8 - second["width"]))
        flow = max(flow * (.82 - .20 * strand), strand * (.28 + .46 * second["intensity"]))
    elif blade == "double" and y < .5:
        color = color_mix(color, CRYSTALS[config["secondary"]], clamp((.5 - y) * 11))
    if display:
        style = display["style"]
        if style == "resonance":
            flow = wave(p[5] * 17 - time * 2.1) ** 3
        elif style == "meditation":
            flow = .25 + .62 * wave(y * 6 - time * 1.7)
        elif style == "guardian":
            flow = wave(phase * 3 - y * 10 - time * 2) ** 6
        elif style == "unstable":
            flow = .68 * flow + .32 * wave(15 * y + phase * 3 + sin(time * 4) * 2)
        elif style == "duality":
            color = color_mix(color, CRYSTALS[config["secondary"]], wave(phase + 10 * y - time * 1.6))
        elif style == "showcase":
            sweep = (time % (19 - 12 * display["frequency"])) * 1.14
            flow = max(flow * .76, .78 * ridge(y - sweep, .18))
        flow = .18 * display["stability"] + flow * (1 - .25 * display["stability"])
    resonance = .025 + .068 * wave(2.4 * t) ** 2 + .035 * flow
    resonance += .014 * min(8, fitted)
    if not active and (age is None or age > .8):
        return color, resonance, 0

    if active and ceremony and age < 3.5:
        if age < 1:
            return color, resonance * .8 * (1 - age), 0
        charge = min(.9, .38 * (age - 1)) * ridge(p[5], .32 + .15 * wave(5 * age))
        return color, charge * (.48 + .52 * wave(age * 10)), clamp((age - 2.4) * charge)
    phase_age = max(0, age - 3.5) if active and ceremony else (age or 0)
    rise = clamp(phase_age / (.53 + .068 * switch))
    progress = rise if active else 1 - clamp(age / .8)
    height = abs(y - .5) * 2 if blade == "double" else y
    height *= (1.30 if blade == "shoto" else 1.1) - .33 * settings["length"]
    front = ridge(height - progress, .17) * (1 - rise ** 5 if active else .74)
    helix = phase + (9 + 1.1 * sleeve) * y - (2.5 + .5 * grip) * t
    width = (.11 + .018 * emitter + .11 * settings["width"]) * (.74 if blade == "shoto" else 1)
    if blade == "dual":
        offset = .12 + .13 * config["secondarySettings"]["length"]
        near = min(hypot(x - .18 * cos(helix - phase), z + .18 * sin(helix - phase)),
                   hypot(x + offset * cos(helix - phase), z - offset * sin(helix - phase)))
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
    if active and progress == 1:
        lit = 1
    filaments = wave(phase * 2 - y * 18 + time * 2.4) ** 9
    sparks = wave(12 * p[5] + phase * 7 - time * 3.6) ** 16 * wave(phase * 5 + y * 31 + time * 1.7) ** 9
    sparkle = display["particles"] * (.20 if display["reduced"] else .52) if display else .25
    core = clamp(core + .15 * filaments + sparks * sparkle)
    power = lit * (.22 + .54 * flow + .13 * wave(helix) ** 3 + .14 * lift + .12 * filaments)
    power *= .62 + .55 * settings["intensity"]
    if display:
        power *= display["brightness"] * (.65 + .45 * display["intensity"])
    if not active:
        power *= progress
    warmup = ridge(progress - .12, .14) * ridge(y, .24) if active else 0
    return color, max(resonance, power, .78 * front, .52 * warmup), clamp(core * lit + .86 * front + .36 * warmup)


def gesture(event, p, age):
    x, y, z, radius, _, distance, grain = p
    kind, slot, direction, strength = (event[key] for key in ("kind", "slot", "direction", "strength"))
    origin = (-.32 if slot == 0 else .32) if event["duel"] else 0
    width = .16 + .16 * strength + .09 * event.get("width", .5)
    progress = .08 + age * (1.55 + .72 * strength) * (1.23 if event.get("blade") == "shoto" else 1)
    if kind == "horizontal":
        travel = (x - origin) * ((1 if slot == 0 else -1) if event["duel"] else direction)
        gap = travel + (.05 if event["duel"] else .58) + .15 * (y - .51) - .13 * z - progress
    elif kind == "vertical":
        if event["duel"]:
            gap = (x - origin) * (1 if slot == 0 else -1) + .05 + direction * .76 * (y - .51) - progress
        else:
            gap = (y if direction > 0 else 1 - y) + .26 * x + .06 - progress
    elif kind == "diagonal":
        dx, dy, dz = event["vector"]
        if event["duel"]:
            gap = (x - origin) * (1 if slot == 0 else -1) + .05 + dy * (y - .51) + dz * z - progress
        else:
            gap = x * dx + (y - .5) * dy + z * dz + .67 - progress
    elif kind == "thrust":
        if event["duel"]:
            gap = hypot(x - origin, y - .51, z) + .05 - progress
        else:
            dx, dy, dz = event.get("vector", (0, 0, 1))
            gap = hypot(x - .22 * dx, y - .48 - .13 * dy, z - .22 * dz) - progress
    elif kind == "block":
        return .68 * ridge(x - origin, .19) * clamp(1 - age / .72), WHITE, .58
    else:
        gap = hypot(x - event["impact"], y - .51, z) - age * 1.37
        hit = max(ridge(gap, .17), ridge(gap + .23, .11) * wave(grain + age * 14) ** 3)
        return hit * clamp(1 - age / .95), GOLD, .85 * hit
    hot = ridge(gap, width)
    trail = ridge(gap + .11, width + .12 + .09 * strength + .023 * event.get("pommel", 0))
    wake = .29 * strength * clamp(1 - age / .22)
    if event["duel"]:
        wake *= clamp(.48 + (x if slot else -x) * 3)
    power = max(wake, hot, trail * (.48 + .44 * strength)) * clamp(1 - age / 1.28)
    return power, CRYSTALS[event["crystal"]], max(wake * .42, hot * (.72 + .27 * strength))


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
        if y < .51:
            surge = .15 + .31 * wave(age * 2.8)
            return .55 * ridge(y - surge, .16), CRYSTALS["red"], .31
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


def assembly_light(event, p, age):
    x, y, z, radius, angle, distance, grain = p
    kind = event["kind"]
    crystal = CRYSTALS[event["crystal"]]
    if kind == "victory":
        roll = ridge(y - age * .63, .2)
        return max(roll, .58 * clamp((age * .68 - y) * 7)), crystal, .86 * roll
    if kind == "part":
        position = (.82, .63, .50, .32, .13, .50, .57, .40)[event["part"]]
        distance = hypot(x, y - position, z)
        if event["part"] == 0:
            distance = abs(y - (.7 + .55 * age)) + .21 * radius
            return .68 * ridge(distance, .18) * clamp(1 - age), crystal, .53
    head = ridge(distance - 1.12 * age, .14 + .08 * (kind == "assemble"))
    core = ridge(distance, .31) * ridge(age, .37)
    power = (.85 if kind in {"confirm", "assemble"} else .62) * max(head, core) * clamp(1 - age / TRANSIENTS[kind])
    return power, crystal, .78 * head


def temple(p, elapsed):
    x, y, z, radius, angle, _, grain = p
    dust = wave(15 * y + 4 * angle - 2.9 * elapsed) ** 11 * wave(5 * x - 7 * z + 4.6 * y + elapsed * .7) ** 8
    cyan = ridge(y - ((elapsed + 3) % 12) * .30, .18) * wave(2 * angle - elapsed) ** 6
    amber = .17 * (1 - y) ** 4 + .11 * dust
    return [GOLD[channel] * amber + (43, 191, 217)[channel] * cyan * .13 for channel in range(3)]


def stasis_clock(now, started):
    age = now - started
    if age <= .35:
        return started + age - age * age / .70
    if age <= .98:
        return started + .175
    if age >= FORCE["stasis"]:
        return now
    t = (age - .98) / (FORCE["stasis"] - .98)
    ease = t * t * (3 - 2 * t)
    return started + .175 + (age - .175) * ease


def renderer(points, path):
    mapped = tuple(coordinates(points))
    state = {"players": [player(), player()], "events": [], "duel": False, "display_slot": 0}
    previous_file = path.with_name("gathering-previous.rgb")
    previous_frame = previous_file.read_bytes() if previous_file.is_file() else b""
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
        stasis = max((event["time"] for event in state["events"]
                      if event["kind"] == "stasis" and 0 <= now - event["time"] < FORCE["stasis"]), default=None)
        frozen = stasis_clock(now, stasis) if stasis is not None else now
        events = []
        for event in state["events"]:
            kind = event["kind"]
            if kind == "stasis":
                continue
            age = frozen - event["time"]
            limit = FORCE.get(kind, SEQUENCES.get(kind, TRANSIENTS.get(kind, 1.28)))
            if 0 <= age < limit:
                effect = force if kind in FORCE else sequence if kind in SEQUENCES else assembly_light if kind in TRANSIENTS else None
                events.append((event, effect, age, limit))
        duel = state["duel"]
        health = state.get("duel_health", (1., 1.))
        boundary = (health[0] - health[1]) * .29
        displayed = state["players"] if duel else (state["players"][state["display_slot"]],)
        sabers = [(entry["config"], entry["active"], None if entry["changed"] is None else max(0, frozen - entry["changed"]),
                   clamp(entry["upright"] - frozen), entry["orientation"], entry["ceremony"], entry["fitted"], state.get("display")) for entry in displayed]
        t = frozen % 10000
        pixels = bytearray()
        intro_age = max(0, now - state.get("entered", now))
        intro = state.get("scene") == "entrance"
        for index, p in enumerate(mapped):
            base = temple(p, intro_age) if intro else [0., 0., 0.]
            if not intro:
                for slot, values in enumerate(sabers):
                    color, strength, core = saber(*values, p, t)
                    split = clamp(.5 + (p[0] - boundary) * (3 if slot else -3)) * (.57 + .43 * health[slot]) if duel else 1
                    for i in range(3):
                        base[i] += (color[i] + (WHITE[i] - color[i]) * core) * strength * split
            if stasis is not None:
                rim = ridge(p[3] - .42 * (1 - p[1]), .16) * .16 * clamp((now - stasis) * 3) * clamp((FORCE["stasis"] - now + stasis) * 3)
                for i in range(3):
                    base[i] += GOLD[i] * rim
            for event, effect, age, limit in events:
                if effect is assembly_light:
                    power, color, core = effect(event, p, age)
                elif effect:
                    power, color, core = effect(event["kind"], p, age)
                    if effect is sequence:
                        veil = min(1, age * 3, (limit - age) * 1.65)
                        base = [value * (1 - .86 * veil) for value in base]
                        power *= veil
                else:
                    power, color, core = gesture(event, p, age)
                for i in range(3):
                    base[i] = min(255, base[i] + (color[i] + (WHITE[i] - color[i]) * core) * power)
            if intro_age < 1.5 and len(previous_frame) == 3 * len(mapped):
                old = clamp(1 - intro_age / 1.5)
                new = clamp((intro_age - .7) / .8)
                pixels.extend(int(min(71, previous_frame[index * 3 + channel] * old + value * .28 * new)) for channel, value in enumerate(base))
            else:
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
