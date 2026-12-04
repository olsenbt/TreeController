"""Map-specific S.H.I.E.L.D. signatures and cinematic frame sequences."""

import argparse
from collections import namedtuple
from hashlib import sha256
import json
from math import atan2, cos, floor, hypot, pi, sin, sqrt, tau
from pathlib import Path
from random import Random

from frame_clips import FRAME_BYTES, FRAME_TIME, HEADER_BYTES, open_clip, play, write_clip
from led_map import read_positions
from spatial_effects import centered_volume, pack_frame

ROOT = Path(__file__).resolve().parent
CLIPS = ROOT / "marvel_frames"
REGISTRY_PATH = ROOT / ("web" if (ROOT / "web").is_dir() else "..") / "assets/marvel/registry.json"
REGISTRY_BYTES = REGISTRY_PATH.read_bytes() if REGISTRY_PATH.is_file() else b"{}"
REGISTRY = json.loads(REGISTRY_BYTES)
SUBJECTS = {"marvel_" + row[0].replace("-", "_"): row for row in REGISTRY.get("subjects", [])}
SPECIAL = {"marvel_assemble", "marvel_snap", "marvel_restore"}
EFFECTS = SUBJECTS.keys() | SPECIAL if SUBJECTS else set()
BEAT = REGISTRY.get("beat", 1.45)
ASSEMBLY_IMPACT = REGISTRY.get("assemblyImpact", 1.68)
ASSEMBLY_RELEASE = REGISTRY.get("assemblyRelease", 2.25)
ASSEMBLY_LOOP = REGISTRY.get("assemblyLoop", 36)
JARVIS_OPENING = REGISTRY.get("jarvisOpening", 17)
JARVIS_MUSIC_AT = REGISTRY.get("jarvisMusicAt", .6)
STONE_BEAT = REGISTRY.get("stoneBeat", .65)
SNAP_AT = STONE_BEAT * 6 + .35
RESTORE_AT = 1.95
PERIOD = 7.2

Point = namedtuple("Point", "x y z angle radius core base dust cell spread")


def wave(value):
    return .5 + .5 * sin(value)


def limit(value):
    return min(1, max(0, value))


def band(value, center, width):
    return max(0, 1 - abs(value - center) / width)


def soft(value, center, width):
    value = band(value, center, width)
    return value * value * (3 - 2 * value)


def lerp(a, b, weight):
    return tuple(int(x + (y - x) * weight) for x, y in zip(a, b))


def rgb(value):
    return tuple(bytes.fromhex(value))


def geometry(points):
    raw = centered_volume(points)
    radius = max(hypot(x, z) for x, _, z in raw) or 1
    volume = []
    for x, y, z in raw:
        x, z = .72 * x / radius, .72 * z / radius
        y += .5
        angle = atan2(z, x)
        radial = hypot(x, z)
        # Continuous spatial hash, ranked to keep the number of missing lights stable.
        dust = sin(x * 28 + y * 21 + z * 23) + .66 * cos(x * 52 - y * 33 + z * 27)
        cell = cos(floor(x * 14) * 2.55 + floor(y * 17) * 1.67 + floor(z * 15) * 3.23)
        volume.append((x, y, z, angle, radial, hypot(radial, y - .48), hypot(radial, y - .08), dust, cell))
    ranked = sorted(range(len(volume)), key=lambda i: volume[i][7])
    order = {index: rank / len(volume) for rank, index in enumerate(ranked)}
    spread = 1.28 if len(points) <= 150 else 1
    return [Point(*row[:7], order[index], row[8], spread) for index, row in enumerate(volume)]


def line(point, start, end, width):
    x, y, z = (point.x - start[0], point.y - start[1], point.z - start[2])
    dx, dy, dz = (end[i] - start[i] for i in range(3))
    position = limit((x * dx + y * dy + z * dz) / max(.0001, dx * dx + dy * dy + dz * dz))
    return soft(hypot(x - dx * position, y - dy * position, z - dz * position), 0, width * point.spread)


def reactor(p, t):
    point = (.70 * cos(t), .25 + .55 * wave(t), .70 * sin(t))
    charge = wave(t * 2)
    ignition = wave(t * 2 - 1.16) ** 9
    reactor_shell = soft(p.core, .065 + charge * .33, .15) * (.52 + .48 * charge)
    wake = line(p, (0, .48, 0), point, .19) * ignition
    shimmer = wave(3 * p.angle - t * 2 + p.y * 10) ** 3
    return .17 + .82 * shimmer, max(reactor_shell, wake)


def shield(p, t):
    center = (.38 * sin(t * 2), .47 + .28 * cos(t), .27 * sin(t))
    depth = (p.x - center[0]) * cos(t) + (p.z - center[2]) * sin(t)
    radius = hypot((p.x - center[0]) * sin(t) - (p.z - center[2]) * cos(t), p.y - center[1])
    disc = soft(depth, 0, .13)
    return disc * band(radius, .31, .16), disc * max(soft(radius, .13, .07), soft(radius, .36, .045))


def lightning(p, t):
    base = .25 * sin(t * 2)
    trunk = line(p, (0, 1.08, 0), (base, .22, .27 * cos(t)), .16)
    branch = line(p, (base * .32, .7, .07), (.61 * cos(t), .34, .61 * sin(t)), .15)
    fork = line(p, (base * .7, .42, .18 * cos(t)), (-.4 * cos(t), .09, .29), .12)
    pulse = wave(4 * t) ** 7
    return max(trunk, branch, fork) * (.30 + .7 * wave(4 * t - .55)), max(trunk, branch * .84, fork * .65) * pulse


def impact(p, t):
    out = (t * 2 % tau) / tau
    strike = hypot(p.x - .22 * cos(t), p.y - .05, p.z - .22 * sin(t))
    front = soft(strike, out * 1.34, .23) * (1 - out * .65)
    debris = wave(p.cell * 5 + p.angle * 3) ** 6 * soft(strike, out * .88, .24) * wave(out * pi)
    breathing = (.31 + .53 * wave(p.angle * 5 + p.y * 7 - t * 2)) * (.93 - .52 * p.y)
    return min(1, breathing + .6 * debris), max(front, debris * .68)


def stealth(p, t):
    scan = soft(p.x * cos(t) + p.z * sin(t), .24 * cos(t * 3), .11)
    discharge = max(line(p, (-.34, .32, .23), (.30, .54, -.26), .12),
                    line(p, (.30, .54, -.26), (.12, .7, .29), .1))
    return scan, discharge * wave(t * 4) ** 10


def arrows(p, t):
    u = (t * 3 % tau) / tau
    bearing = floor(t * 3 / tau) * tau / 3
    start = (.65 * cos(bearing), .23, .65 * sin(bearing))
    end = (-.50 * cos(bearing), .72, -.50 * sin(bearing))
    flight = min(1, u / .72)
    head = lerp_point(start, end, flight)
    trail = line(p, lerp_point(start, end, max(0, flight - .43)), head, .18)
    tip = soft(hypot(p.x - head[0], p.y - head[1], p.z - head[2]), 0, .16) * (u < .74)
    burst = soft(hypot(p.x - end[0], p.y - end[1], p.z - end[2]), (u - .72) * 1.22, .19) if u >= .72 else 0
    return max(trail * (1 - .62 * flight ** 6), .10 * wave(p.angle - t)), max(tip, burst * (1 - u) * 3)


def lerp_point(start, end, amount):
    return tuple(a + (b - a) * amount for a, b in zip(start, end))


def hex_field(p, t):
    tendril = wave(p.angle * 6 + p.y * 14 + 2.9 * sin(p.y * 8 - t * 2) + t * 3) ** 4
    return tendril, soft(p.core, .7 * wave(t), .15) * wave(p.angle * 2 - t * 2)


def phase(p, t):
    beam = line(p, (0, .79, 0), (.75 * cos(t), .76, .75 * sin(t)), .17)
    return wave(p.y * 12 + t * 3 + p.angle) ** 3 * (1 - wave(t) ** 4), beam * wave(t * 2) ** 4


def tracers(p, t):
    aim = (.34 * sin(t), .29, .37 * cos(t))
    left = line(p, (-.39, .92, -.28), aim, .21)
    right = line(p, (.39, .92, .28), aim, .21)
    volley = max(left * wave(p.y * 26 + 4 * t) ** 6, right * wave(p.y * 26 + 4 * t + pi) ** 6)
    return volley, soft(hypot(p.x - aim[0], p.y - aim[1], p.z - aim[2]), 0, .22) * wave(4 * t) ** 3


def web(p, t):
    a = (0, .16, 0)
    b = (.42 * cos(t), .62, .42 * sin(t))
    c = (.49 * cos(t + 1.9), .84, .49 * sin(t + 1.9))
    d = (.58 * cos(t - 1.4), .47, .58 * sin(t - 1.4))
    shoot = (t % tau) / tau
    strand = line(p, a, b, .13) + line(p, b, c, .11) + line(p, b, d, .11)
    return wave(p.angle * 2 + t * 2), strand * band(p.y, shoot * 1.22, .32)


def portal(p, t):
    across = p.x * cos(t) + p.z * sin(t)
    normal = p.z * cos(t) - p.x * sin(t)
    first = soft(normal + .42 * (p.y - .57), 0, .15) * soft(hypot(across, p.y - .57), .32, .105)
    second = soft(across - .37 * (p.y - .4), 0, .13) * soft(hypot(normal, p.y - .4), .47, .11)
    return max(first * .7, second), first * (.38 + .62 * wave(p.angle * 7 - 2 * t))


def kinetic(p, t):
    charge = wave(t * 2) ** 4
    return charge * wave(p.angle * 4 - p.y * 13 + t) ** 3, soft(p.core, (.78 * ((t + .15) % pi)) / pi, .135) * (1 - charge)


def binary(p, t):
    rise = (t * 2 % tau) / tau
    wake = wave(p.angle * 2 + p.y * 11 - t * 3) ** 5
    return wake * (.5 + .5 * p.y), soft(p.radius, 0, .30) * soft(p.y, rise, .37)


def scale_field(p, t):
    radius = .07 + .74 * wave(t * 2) ** 2
    return soft(p.core, radius * .65, .16), soft(p.core, radius, .10) * wave(p.angle * 3 + t)


def wings(p, t):
    center = (.38 * cos(t * 2), .51 + .24 * sin(t), .33 * sin(t * 2))
    left, right = (center[0] - .32, center[1] + .16, center[2]), (center[0] + .32, center[1] + .16, center[2])
    wing = max(line(p, center, left, .20), line(p, center, right, .20))
    return wing * (.27 + .73 * wave(t * 6)), line(p, center, (center[0], center[1] - .18, center[2] + .42), .15) * wave(t * 3) ** 5


def rings(p, t):
    height = (p.y + .10 * sin(p.angle + t)) * 10
    float_band = wave(height * tau - 3 * t) ** 5
    return float_band * soft(p.radius, .31, .29), float_band * wave(p.angle * 3 - t * 2) ** 4


def crescent(p, t):
    x = p.x * cos(t) + p.z * sin(t)
    z = -p.x * sin(t) + p.z * cos(t)
    radius = hypot(x, p.y - .55)
    edge = soft(z, 0, .21) * soft(radius, .39, .13)
    return edge * wave(2 * t + p.y * 4), edge * limit((.28 - hypot(x - .25, p.y - .55)) * -8)


def frost(p, t):
    close = soft(p.y, .48 + .3 * sin(t), .22) * wave(p.angle - 2 * t) ** 3
    rim = soft(hypot(p.x + .42 * cos(t), p.y - .36, p.z + .42 * sin(t)), .12, .23)
    return close, rim * wave(t * 3) ** 4


def dual(p, t):
    side = cos(t)
    left = line(p, (-.42, .31, -.22), (.20, .82, .41), .23)
    right = line(p, (.42, .31, .22), (-.20, .82, -.41), .23)
    return left * wave(t * 4), right * wave(t * 4 + pi) ** 3 * (.8 + .2 * side)


def blade(p, t):
    one = p.x * cos(t) + p.z * sin(t) + (p.y - .5) * .55
    two = p.x * cos(t + .8) + p.z * sin(t + .8) - (p.y - .5) * .66
    return soft(one, .2 * sin(t * 3), .135), soft(two, -.2 * cos(t * 3), .105) * wave(t * 3) ** 3


def scatter(p, t):
    r = hypot(p.x + .36 * cos(t), p.y - .34, p.z + .36 * sin(t))
    return wave(p.angle * 6 + t * 5 + p.y * 13) ** 7, soft(r, (t * 3 % tau) / tau, .23) * (.35 + .65 * wave(p.cell * 7 + t * 2))


def growth(p, t):
    root = p.angle * 5 + .77 * sin(p.y * 11 + p.angle)
    split = sin(p.y * 8 + p.angle * 2.0) * max(0, p.y - .25) * 6
    tendrils = max(wave(root + split) ** 8, .78 * wave(root - split) ** 9)
    height = .48 + .42 * wave(t + .7 * sin(p.angle * 3))
    sap = wave(root + p.y * 18 - t * 3) ** 4 * tendrils
    return tendrils * limit((height - p.y) * 7), max(soft(p.y, height, .19) * tendrils, sap * .25)


def duel(p, t):
    forward = hypot(p.x - .55, p.y - .32, p.z)
    back = hypot(p.x + .55, p.y - .32, p.z)
    return soft(forward, wave(t * 2) * .92, .16), soft(back, wave(t * 2 + pi) * .92, .17)


def empathy(p, t):
    pulse = .34 * cos(t)
    left, right = hypot(p.x + pulse, p.y - .60, p.z), hypot(p.x - pulse, p.y - .60, p.z)
    return max(soft(left, .29, .35), soft(right, .29, .35)), soft(max(left, right), .26, .31) * wave(t * 2)


def elastic(p, t):
    rise = .5 + .31 * sin(t * 2)
    long = line(p, (-.56 * cos(t), .17, -.40 * sin(t)), (.66 * cos(t), rise, .61 * sin(t)), .14)
    short = line(p, (0, rise, 0), (.32 * sin(t), .91, -.30 * cos(t)), .14)
    return max(long, short), long * soft(p.y, rise, .24)


def cloak(p, t):
    rad = .26 + .20 * wave(t)
    sphere = hypot(p.x - .24 * sin(t), p.y - .53, p.z)
    return soft(sphere, rad, .14), soft(sphere, rad + .09, .058) * wave(p.angle * 4 - t * 2) ** 2


def flame(p, t):
    plume = wave(p.angle * 4 + p.y * 15 - t * 4 + 1.3 * sin(p.cell * 3 - t)) ** 3
    return plume * (1 - .42 * p.y), plume * wave(18 * p.y - t * 5 + p.angle * 5) ** 5


def tectonic(p, t):
    fracture = wave(p.cell * 4 + p.y * 15 + p.angle * 4) ** 5
    return .35 + .42 * wave(p.cell * 2 - t), fracture * soft(p.base, 1.05 * wave(t * 2), .20)


def stones(p, t):
    return wave(p.y * 7 + 3 * p.angle - 2 * t) ** 3, soft(p.core, .32 * wave(t), .19)


def network(p, t):
    row = p.y * 17 + t * 4
    beam = wave(row) ** 4
    return beam * (.4 + .6 * wave(p.angle * 8)), beam * wave(p.cell * 4) ** 6


def mirage(p, t):
    a = p.x * cos(t) + p.z * sin(t)
    width = .12 + .23 * wave(t * 2)
    return max(soft(a, width, .135), soft(a, -width, .135)), soft(a, 0, .095) * wave(t * 2 + pi) ** 4


def spires(p, t):
    spike = wave(p.angle * 6 + p.y * 11 + t) ** 9
    return spike * band(p.y, .35 + .26 * cos(p.angle * 3 + t), .45), spike * wave(t * 3 - p.y * 7) ** 6


def vortex(p, t):
    eye = .12 + .22 * p.y + .06 * sin(t * 2)
    twist = wave(p.angle * 4 + p.y * 13 + t * 3) ** 5
    return twist, soft(p.radius, eye, .18) * soft(p.y, .65, .47)


def illusion(p, t):
    hatch = wave(p.x * 22 + p.z * 22 + t * 3) * wave(p.y * 22 - t * 2)
    return hatch ** 3, soft(p.x * cos(t) + p.z * sin(t), p.cell * .10, .16) * wave(t * 3) ** 5


def predator(p, t):
    side = .30 * sin(t)
    r1 = hypot(p.x - side, p.y - .29, p.z)
    r2 = hypot(p.x + side, p.y - .59, p.z)
    return wave(p.angle * 3 - p.y * 8 + t) ** 6, max(soft(r1, .85 * wave(t * 2), .16), soft(r2, .65 * wave(t * 2 + pi), .13))


def drain(p, t):
    pull = wave(p.angle * 5 - p.y * 14 + 3 * t) ** 3
    return pull * soft(p.core, .68 * (1 - (t * 2 % tau) / tau), .27), soft(p.core, .15, .20) * wave(t * 2) ** 3


def time_planes(p, t):
    clock = sin(t) * 4
    plane = wave(p.y * 22 + p.z * 6 + clock) ** 6
    return plane, wave(p.y * 11 - p.x * 9 - clock + .8) ** 8 * wave(t * 2)


def consume(p, t):
    horn = soft(abs(p.x - .1 * sin(t)), .20 + max(0, p.y - .45) * .47, .17)
    return soft(p.core, .38 + .10 * wave(t * 2), .23) * wave(p.angle * 3 + t), horn * soft(p.y, .72, .34)


def hijack(p, t):
    blade_gain, edge = blade(p, -t * 2)
    return max(blade_gain, wave(p.cell * 2 + t * 5 + 22 * p.y) ** 9 * .7), edge * (.6 + .4 * sin(t * 3))


def claws(p, t):
    traveling = .75 * sin(t) - p.z * .3
    slant = p.x + p.y * .86 - traveling
    cuts = max(soft(slant, center, .075) for center in (.13, .30, .47))
    return soft(slant, .31, .38) * .55, cuts * soft(p.y, .48 - .25 * cos(t), .50)


def jarvis(p, t):
    orbital = wave(p.angle * 3 - t * 2 + p.y * 7) ** 7
    ring = soft(p.y, .50 + .30 * sin(t), .104)
    probe = soft(p.x * cos(t) + p.z * sin(t), 0, .13) * soft(p.y, .66, .34)
    return max(orbital * .6, ring), max(probe * .68, orbital * ring)


def pegasus(p, t):
    core = soft(p.radius, .14 + .13 * wave(t), .23)
    pulse = soft(p.y, .15 + .71 * ((t * 2 % tau) / tau), .24)
    exhaust = wave(p.angle * 5 - p.y * 21 + t * 4) ** 6
    return max(core * pulse, exhaust * (1 - p.y) * .62), max(core * pulse * .92, exhaust * pulse * .6)


def hydra(p, t):
    direction = wave(p.angle * 6 + p.y * 12 + 1.7 * sin(p.y * 7 - t))
    relay = soft(p.z * cos(t) - p.x * sin(t), 0, .14)
    packet = soft(p.y, .50 + .34 * sin(t * 2 + p.angle * 2), .18)
    return direction ** 6 * (.48 + .52 * wave(t * 2)), relay * packet * wave(t * 3) ** 2


def herbie(p, t):
    turn = (t % tau) / tau
    sweep = soft(p.y, .14 + .67 * wave(t * 2), .13)
    eyes = soft(p.y, .56, .16) * max(wave(p.angle * 2 - t) ** 12, wave(p.angle * 2 - t + 1.1) ** 12)
    ping = soft(p.core, .54 * turn, .17) * (1 - turn)
    return max(sweep, eyes * .88), max(eyes * (.42 + wave(t * 3) * .5), ping * .56)


FIELDS = {
    "reactor": reactor, "shield": shield, "lightning": lightning, "impact": impact, "stealth": stealth,
    "arrows": arrows, "hex": hex_field, "phase": phase, "tracers": tracers, "web": web, "portal": portal, "kinetic": kinetic,
    "binary": binary, "scale": scale_field, "wings": wings, "rings": rings, "crescent": crescent, "frost": frost, "dual": dual,
    "blade": blade, "scatter": scatter, "growth": growth, "duel": duel, "empathy": empathy,
    "elastic": elastic, "cloak": cloak, "flame": flame, "tectonic": tectonic, "stones": stones,
    "network": network, "mirage": mirage, "spires": spires, "vortex": vortex, "illusion": illusion,
    "predator": predator, "drain": drain, "time": time_planes, "consume": consume, "hijack": hijack, "claws": claws,
    "jarvis": jarvis, "pegasus": pegasus, "hydra": hydra, "herbie": herbie,
}


def frame_source(script, volume):
    row = SUBJECTS[script]
    base, body, peak = map(rgb, row[8])
    field = FIELDS[row[9]]
    shadow = lerp((0, 0, 0), base, .22)
    colors = [lerp(shadow, body, index / 63) for index in range(64)]
    highlights = [[lerp(color, peak, index / 31) for index in range(32)] for color in colors]

    def frame(elapsed):
        phase = elapsed * tau / PERIOD
        for point in volume:
            glow, highlight = field(point, phase)
            yield highlights[int(63 * limit(glow))][int(31 * limit(highlight))]
    return frame


def assemble(volume):
    team = [SUBJECTS["marvel_" + name.replace("-", "_")] for name in REGISTRY["assembly"]]
    fields = [FIELDS[row[9]] for row in team]
    palettes = [tuple(map(rgb, row[8])) for row in team]
    section = BEAT * len(fields)
    impact = section + ASSEMBLY_IMPACT
    intro = impact + ASSEMBLY_RELEASE

    # Staggered, repeatable event schedules are baked into Olympia's loop.
    random = Random(2019)
    schedules = []
    for index, (gap, burst) in enumerate(((4.5, 1.5), (5.4, 2.4), (7.1, 1.2), (6.5, 2.0), (5.9, 1.1), (5.2, 1.7))):
        cursor = .35 + index * 1.05
        events = []
        while cursor < ASSEMBLY_LOOP:
            events.append((cursor, burst))
            cursor += gap + random.uniform(-.8, 1.3)
        schedules.append(events)

    rates = (4, 5, 4, 5, 6, 7)
    anchors = [(.57 * cos(index * tau / 6), .16 + .14 * index, .57 * sin(index * tau / 6)) for index in range(6)]
    center = (0, .49, 0)

    def layer_strengths(t, joined):
        if joined:
            values = []
            for index in range(len(fields)):
                age = t - index * BEAT
                strength = 0 if age <= 0 else limit(age * 2.6) * (.52 + .48 * band(age, .94, 1.20))
                values.append((strength, (age + .15) * .86))
            return values
        values = []
        for index, events in enumerate(schedules):
            hit = max(soft((t - start) % ASSEMBLY_LOOP, span * .40, span * .60) for start, span in events)
            phase = t * tau * rates[index] / ASSEMBLY_LOOP + index * .91
            values.append((.42 + .58 * hit, phase))
        return values

    def combined(layers):
        for point in volume:
            red = green = blue = 0
            max_red = max_green = max_blue = 0
            for index, (weight, phase) in enumerate(layers):
                if weight <= 0:
                    continue
                glow, highlight = fields[index](point, phase)
                ambient = .045 + .61 * limit(glow)
                flare = limit(highlight) * .98
                shadow, base, peak = palettes[index]
                # Keep each character's footprint legible where volumes intersect.
                r = (shadow[0] * .032 + base[0] * ambient * (1 - flare) + peak[0] * flare) * weight
                g = (shadow[1] * .032 + base[1] * ambient * (1 - flare) + peak[1] * flare) * weight
                b = (shadow[2] * .032 + base[2] * ambient * (1 - flare) + peak[2] * flare) * weight
                red, green, blue = red + r, green + g, blue + b
                max_red, max_green, max_blue = max(max_red, r), max(max_green, g), max(max_blue, b)
            yield (min(255, int(max_red * .83 + red * .23)),
                   min(255, int(max_green * .83 + green * .23)),
                   min(255, int(max_blue * .83 + blue * .23)))

    def frame(elapsed):
        if elapsed < section:
            yield from combined(layer_strengths(elapsed, True))
        elif elapsed < impact:
            progress = (elapsed - section) / ASSEMBLY_IMPACT
            pull = progress * progress * (3 - 2 * progress)
            positions = [lerp_point(anchor, center, pull) for anchor in anchors]
            trails = [lerp_point(anchor, center, max(0, pull - .24)) for anchor in anchors]
            for point, base in zip(volume, combined(layer_strengths(elapsed, True))):
                color = lerp((3, 7, 18), base, .56 * (1 - pull))
                for index, node in enumerate(positions):
                    spark = soft(hypot(point.x-node[0], point.y-node[1], point.z-node[2]), 0, .28)
                    spark = max(spark, .40 * line(point, trails[index], node, .18))
                    color = lerp(color, palettes[index][1], spark * (1 - pull * .53))
                kernel = soft(point.core, 0, .18 + .13 * pull) * pull ** 2
                yield lerp(color, (211, 246, 255), kernel)
        elif elapsed < intro:
            progress = (elapsed - impact) / ASSEMBLY_RELEASE
            for point, battle in zip(volume, combined(layer_strengths(0, False))):
                front = soft(point.core, 1.12 * progress, .24) * (1 - .28 * progress)
                afterglow = soft(point.core, max(0, 1.06 * progress - .18), .27) * progress
                reveal = limit((1.37 * progress - point.core + .16) * 3.5)
                ground = lerp((3, 8, 19), battle, reveal)
                wake = lerp(ground, palettes[int((point.angle + pi) * 6 / tau) % 6][1], afterglow * .38)
                yield lerp(wake, (211, 244, 255), front)
        else:
            yield from combined(layer_strengths(elapsed - intro, False))
    return frame, intro, ASSEMBLY_LOOP


def jarvis_frames(volume, normal):
    def frame(elapsed):
        if elapsed >= JARVIS_OPENING:
            yield from normal(elapsed - JARVIS_OPENING)
            return
        music = max(0, elapsed - JARVIS_MUSIC_AT)
        beat = (music / .53) % 1
        phrase = (music / 2.12) % 1
        reveal = limit(elapsed / 1.5)
        handoff = limit((JARVIS_OPENING - elapsed) * 1.3)
        for point, idle in zip(volume, normal(elapsed - JARVIS_OPENING)):
            ignition = soft(point.y, min(1, reveal * 1.2), .22) * (1 - reveal)
            rotation = wave(point.angle * 3 + point.y * 9 - music * 4) ** 6
            ripple = soft(point.core, phrase * 1.13, .22) * (1 - phrase * .48)
            drive = (.16 + .8 * (1 - beat) ** 2) * rotation * reveal
            color = lerp((4, 10, 28), (33, 176, 235), drive)
            color = lerp(color, (255, 154, 56), .65 * ripple * wave(point.angle + music * 2))
            color = lerp(color, (212, 246, 255), max(ignition, ripple * .68))
            yield lerp(idle, color, handoff * limit(elapsed * 3))
    return frame


def snap_frames(volume, normal):
    colors = [rgb(color) for _, color in REGISTRY["stones"]]
    positions = [(.37 * cos(index * tau / 6), .34 + .09 * index, .37 * sin(index * tau / 6)) for index in range(6)]
    distances = [[hypot(p.x - x, p.y - y, p.z - z) for x, y, z in positions] for p in volume]

    def frame(elapsed):
        if elapsed < SNAP_AT:
            charged = min(6, 1 + int(elapsed / STONE_BEAT))
            for p, offsets in zip(volume, distances):
                firing = [soft(offset, 0, .30) * limit((elapsed - i * STONE_BEAT) * 3)
                          for i, offset in enumerate(offsets[:charged])]
                strength = max(firing)
                converge = soft(p.core, .14, .22) * limit((elapsed - 3.15) * 1.25)
                yield lerp(lerp((8, 3, 24), colors[firing.index(strength)], strength), (248, 229, 181), converge)
            return
        fade = elapsed - SNAP_AT
        for p, color in zip(volume, normal(elapsed)):
            if p.dust < .5:
                time = fade - p.dust * 1.75
                visible = 1 - limit(time * 2.7)
                dust = lerp(color, (238, 173, 117), band(time, .08, .22) * .58)
                yield lerp((0, 0, 0), dust, visible)
            else:
                yield color
    return frame


def restore_frames(volume, normal):
    def frame(elapsed):
        for p, color in zip(volume, normal(elapsed)):
            if p.dust >= .5:
                yield lerp(color, (149, 255, 187), soft(p.base, elapsed * .27, .23))
                continue
            front = elapsed - RESTORE_AT - (.5 - p.dust) * 1.65
            yield lerp((0, 0, 0), lerp(color, (119, 255, 180), band(front, .20, .30)), limit(front * 2.8))
    return frame


def animation(script, volume):
    if script == "marvel_assemble":
        return assemble(volume)
    if script == "marvel_snap":
        return snap_frames(volume, frame_source("marvel_thanos", volume)), SNAP_AT + 1.4, PERIOD
    if script == "marvel_restore":
        return restore_frames(volume, frame_source("marvel_hulk", volume)), RESTORE_AT + 1.4, PERIOD
    if script == "marvel_jarvis":
        return jarvis_frames(volume, frame_source(script, volume)), JARVIS_OPENING, PERIOD
    return frame_source(script, volume), 0, PERIOD


def key(script, points):
    files = [Path(__file__), ROOT / "spatial_effects.py"]
    source = b"\0".join(path.read_bytes().replace(b"\r\n", b"\n") for path in files)
    layout = json.dumps((script, FRAME_TIME, points), separators=(",", ":")).encode("utf-8")
    return sha256(source + REGISTRY_BYTES.replace(b"\r\n", b"\n") + layout).digest()


def frame_index(elapsed, first, loop):
    tick = round(elapsed / FRAME_TIME)
    return tick if tick < first else first + (tick - first) % loop


def clip_lengths(script):
    if script == "marvel_assemble":
        return BEAT * 6 + ASSEMBLY_IMPACT + ASSEMBLY_RELEASE, ASSEMBLY_LOOP
    if script == "marvel_snap":
        return SNAP_AT + 1.4, PERIOD
    if script == "marvel_restore":
        return RESTORE_AT + 1.4, PERIOD
    if script == "marvel_jarvis":
        return JARVIS_OPENING, PERIOD
    return 0, PERIOD


def run(script, points, masked):
    volume = geometry(points)
    first, loop = (round(length / FRAME_TIME) for length in clip_lengths(script))
    mask = int.from_bytes(bytes(value for p in volume for value in (0 if p.dust < .5 else 255,) * 3), "little")
    cached = open_clip(CLIPS / (script + ".rgb"), key(script, points))
    if cached and cached[1] != first + loop:
        cached[0].close()
        cached = None

    def output(data):
        return (int.from_bytes(data, "little") & mask).to_bytes(FRAME_BYTES, "little") if masked else data

    if cached:
        with cached[0] as source:
            def frame(elapsed):
                tick = frame_index(elapsed, first, loop)
                source.seek(HEADER_BYTES + tick * FRAME_BYTES)
                return output(source.read(FRAME_BYTES))
            play(render=frame)
    else:
        render, _, _ = animation(script, volume)
        play(render=lambda elapsed: output(pack_frame(render(frame_index(elapsed, first, loop) * FRAME_TIME))))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("effect", nargs="?", choices=sorted(EFFECTS))
    parser.add_argument("--positions", type=Path)
    parser.add_argument("--bake-dir", type=Path)
    parser.add_argument("--masked", action="store_true")
    args = parser.parse_args()
    if not (args.effect or args.bake_dir):
        parser.error("choose an effect or use --bake-dir")
    points = read_positions(args.positions)
    if args.bake_dir:
        volume = geometry(points)
        for script in (args.effect,) if args.effect else sorted(EFFECTS):
            frame, intro, loop = animation(script, volume)
            count = round(intro / FRAME_TIME) + round(loop / FRAME_TIME)
            write_clip(args.bake_dir / (script + ".rgb"), key(script, points),
                       (pack_frame(frame(tick * FRAME_TIME)) for tick in range(count)))
            print(script, count, flush=True)
    else:
        run(args.effect, points, args.masked)


if __name__ == "__main__":
    main()
