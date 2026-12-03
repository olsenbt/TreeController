"""Record installed animations off-device without an LED driver."""

import argparse
from bisect import bisect_right
from contextlib import ExitStack
import os
from pathlib import Path
import random
import runpy
import sys
from tempfile import TemporaryDirectory
import time
from types import SimpleNamespace
from unittest.mock import patch

from frame_clips import FRAME_TIME, write_clip
from led_map import PIXEL_COUNT, read_positions, write_legacy_maps
from legacy_effects import LEGACY_SCRIPTS, LIVE_ONLY, clip_key, find_program

LOOP_SECONDS = 21
OVERLAP = .9
SOURCE_FRAME_TIME = 1 / 35
LONG_EFFECTS = {"sparkleWaves", "rainbow_ring"}


class CaptureComplete(BaseException):
    pass


def capture(program, maps, duration):
    clock = 0.0
    samples = []

    def advance(seconds):
        nonlocal clock
        clock += seconds
        if clock > duration + 2:
            raise CaptureComplete

    class Pixels:
        def __init__(self, pin, n, *, auto_write=True, brightness=1, pixel_order="GRB"):
            if n != PIXEL_COUNT:
                raise ValueError(f"{program.name} requested {n} LEDs instead of {PIXEL_COUNT}")
            self.colors = [(0, 0, 0)] * n
            self.order = tuple("RGB".index(channel) for channel in pixel_order)
            self.auto_write = auto_write
            self.brightness = brightness

        def __len__(self):
            return len(self.colors)

        def __getitem__(self, index):
            return self.colors[index]

        def __setitem__(self, index, value):
            self.colors[index] = value
            if self.auto_write:
                self.show()

        def fill(self, color):
            self[:] = [color] * len(self)

        def show(self):
            nonlocal clock
            if samples:
                clock = max(clock, samples[-1][0] + SOURCE_FRAME_TIME)
            if clock > duration + 2:
                raise CaptureComplete
            table = bytes(int(channel * self.brightness) for channel in range(256))
            slots = self.order
            frame = bytes(color[channel] for color in self.colors for channel in slots).translate(table)
            samples.append((clock, frame))
            if clock >= duration:
                raise CaptureComplete

    random_state = random.getstate()
    starting_directory = Path.cwd()
    try:
        random.seed(0)
        os.chdir(maps)
        with ExitStack() as patches:
            patches.enter_context(patch.dict(sys.modules, {
                "board": SimpleNamespace(D18=None),
                "neopixel": SimpleNamespace(NeoPixel=Pixels, RGB="RGB", GRB="GRB"),
            }))
            patches.enter_context(patch.object(sys, "argv", [str(program)]))
            patches.enter_context(patch.object(time, "sleep", advance))
            patches.enter_context(patch.object(time, "monotonic", lambda: clock))
            patches.enter_context(patch.object(time, "time", lambda: 1_700_000_000 + clock))
            runpy.run_path(str(program), run_name="__main__")
    except CaptureComplete:
        pass
    finally:
        os.chdir(starting_directory)
        random.setstate(random_state)
    if len(samples) < 2 or samples[-1][0] < duration - SOURCE_FRAME_TIME:
        raise ValueError(f"{program.name} did not produce a continuous animation")
    return samples


def blend(first, second, amount):
    weight = round(amount * 256)
    if not weight:
        return first
    if weight == 256:
        return second
    return bytes((a * (256 - weight) + b * weight + 128) >> 8 for a, b in zip(first, second))


def loop_frames(samples, seconds):
    timestamps, frames = zip(*samples)

    def sample(at):
        right = bisect_right(timestamps, at)
        if not right:
            return frames[0]
        if right == len(frames):
            return frames[-1]
        left = right - 1
        fraction = (at - timestamps[left]) / (timestamps[right] - timestamps[left])
        return blend(frames[left], frames[right], fraction)

    for tick in range(round(seconds / FRAME_TIME)):
        elapsed = tick * FRAME_TIME
        current = sample(elapsed + OVERLAP)
        if elapsed < seconds - OVERLAP:
            yield current
        else:
            offset = elapsed - (seconds - OVERLAP)
            weight = offset / OVERLAP
            yield blend(current, sample(offset), weight * weight * (3 - 2 * weight))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--controller-dir", type=Path, required=True)
    parser.add_argument("--positions", type=Path, required=True)
    parser.add_argument("--bake-dir", type=Path, required=True)
    parser.add_argument("effects", nargs="*", help="Script names to record. Defaults to all installed legacy animations.")
    args = parser.parse_args()
    selected = args.effects or sorted(LEGACY_SCRIPTS - LIVE_ONLY)
    points = read_positions(args.positions)
    root = args.controller_dir.resolve()
    args.bake_dir.parent.mkdir(parents=True, exist_ok=True)
    failures = []
    with TemporaryDirectory(dir=args.bake_dir.resolve().parent) as directory:
        maps = Path(directory)
        write_legacy_maps(points, maps)
        for script in selected:
            if script not in LEGACY_SCRIPTS - LIVE_ONLY:
                parser.error(f"{script} is not a recordable legacy effect")
            program = find_program(script, root)
            if program is None:
                if args.effects:
                    parser.error(f"{script} is not installed in {root}")
                continue
            seconds = 33 if script in LONG_EFFECTS else LOOP_SECONDS
            key = clip_key(program, points)
            try:
                samples = capture(program, maps, seconds + OVERLAP)
                write_clip(args.bake_dir / (script + ".rgb"), key, loop_frames(samples, seconds))
            except (OSError, ValueError, TypeError, KeyError, IndexError) as error:
                print(f"{script}: {error}", file=sys.stderr)
                failures.append(script)
                continue
            print(f"{script}: {seconds}s from {program.name}", flush=True)
    if failures:
        raise SystemExit("Could not record: " + ", ".join(failures))


if __name__ == "__main__":
    main()
