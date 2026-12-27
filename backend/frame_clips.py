"""Play map-specific RGB frame loops with a monotonic hardware clock."""

import hashlib
import json
import struct
import os
from pathlib import Path
import sys
from tempfile import NamedTemporaryFile
import time

from led_map import PIXEL_COUNT

FRAME_TIME = 1 / (22 if PIXEL_COUNT >= 750 else 30)
FRAME_BYTES = PIXEL_COUNT * 3
HEADER_BYTES = hashlib.sha256().digest_size


def write_clip(path, key, frames):
    path.parent.mkdir(parents=True, exist_ok=True)
    output = NamedTemporaryFile(dir=path.parent, delete=False)
    temporary = Path(output.name)
    try:
        with output:
            output.write(key)
            for frame in frames:
                if len(frame) != FRAME_BYTES:
                    raise ValueError(f"Invalid RGB frame length for {path.name}")
                output.write(frame)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def open_clip(path, key=None):
    try:
        clip = path.open("rb")
    except FileNotFoundError:
        return None
    header = clip.read(HEADER_BYTES)
    frame_count, leftover = divmod(os.fstat(clip.fileno()).st_size - HEADER_BYTES, FRAME_BYTES)
    if frame_count < 1 or leftover or (key is not None and header != key):
        clip.close()
        return None
    return clip, frame_count


def frame_number(tick, count, repeat):
    """Play the introduction once and wrap only the repeating section."""
    return tick if tick < count else repeat + (tick - count) % (count - repeat)


def performance_args(path, script, seconds):
    """Check the local show index and clip before stopping the current effect."""
    index = json.loads(path.with_suffix(".rgb.json").read_text())
    fps = round(1 / FRAME_TIME)
    if index["pixels"] != PIXEL_COUNT or index["fps"] != fps:
        raise ValueError("Show was rendered for another tree")
    first, count, repeat = index["tracks"][script]
    clip = open_clip(path, bytes.fromhex(index["key"]))
    if not clip:
        raise ValueError("Missing or stale show")
    source, total = clip
    source.close()
    if first < 0 or first + count > total or not 0 <= repeat < count or not 0 <= seconds * fps < count:
        raise ValueError("Invalid show range")
    return (str(path), index["key"], str(first), str(count), str(repeat), str(seconds * fps))


def preview_window(marker, pid):
    """Return the next 1.5 seconds only for the currently running clip player."""
    try:
        owner, path, start, count, *track = json.loads(marker.read_text())
        first, repeat = track or (0, 0)
        if owner != pid:
            return None
        position = max(0, (time.monotonic() - start) / FRAME_TIME)
        index = frame_number(int(position), count, repeat)
        length = round(1.5 / FRAME_TIME)
        with open(path, "rb") as source:
            source.seek(HEADER_BYTES + (first + index) * FRAME_BYTES)
            data = source.read(min(length, count - index) * FRAME_BYTES)
            if len(data) < length * FRAME_BYTES:
                source.seek(HEADER_BYTES + (first + repeat) * FRAME_BYTES)
                data += source.read(min((count - repeat) * FRAME_BYTES, length * FRAME_BYTES - len(data)))
        if len(data) == length * FRAME_BYTES:
            return struct.pack(">4sIId", b"RGB1", round(1 / FRAME_TIME), pid, position) + data
    except (OSError, ValueError):
        return None


def play(*, clip=None, render=None, track=None):
    import board
    import neopixel

    pixels = neopixel.NeoPixel(board.D18, PIXEL_COUNT, auto_write=False, pixel_order=neopixel.RGB)
    first = repeat = tick = 0
    if clip:
        source, frame_count = clip
        if track:
            first, frame_count, repeat, tick = track
    start = time.monotonic() - tick * FRAME_TIME
    marker = os.getenv("TREE_PREVIEW_MARKER")
    if clip and marker:
        try:
            Path(marker).write_text(json.dumps([os.getpid(), str(Path(source.name).resolve()), start, frame_count, first, repeat]))
        except OSError:
            pass  # A missing preview must never interrupt the strand.
    try:
        while True:
            now = time.monotonic()
            remaining = start + tick * FRAME_TIME - now
            if remaining > 0:
                time.sleep(remaining)
                continue
            elapsed = now - start
            tick = max(tick, int(elapsed / FRAME_TIME))
            if clip:
                source.seek(HEADER_BYTES + (first + frame_number(tick, frame_count, repeat)) * FRAME_BYTES)
                packed = source.read(FRAME_BYTES)
            else:
                packed = render(elapsed)
            pixels._transmit(bytearray(packed))
            tick += 1
    except KeyboardInterrupt:
        pixels._transmit(bytearray(FRAME_BYTES))


if __name__ == "__main__":
    loop = open_clip(Path(sys.argv[1]), bytes.fromhex(sys.argv[2]))
    if loop is None:
        raise SystemExit("The RGB loop is missing or stale.")
    with loop[0]:
        play(clip=loop, track=tuple(map(int, sys.argv[3:])))
