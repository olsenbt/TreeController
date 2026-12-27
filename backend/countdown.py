"""Pacific New Year show. All cue times are absolute, including rehearsals."""

from datetime import datetime
import json
from pathlib import Path
import struct
import sys
import time
from zoneinfo import ZoneInfo

from frame_clips import FRAME_BYTES, FRAME_TIME
from led_map import PIXEL_COUNT

PACIFIC = ZoneInfo("America/Los_Angeles")
FPS = round(1 / FRAME_TIME)
DAY, BUILD, FINALE, PARTY = 20, 300, 90, 24
ORIGIN = DAY + BUILD
SIZE = (ORIGIN + FINALE + PARTY) * FPS * FRAME_BYTES
SHOW = Path(__file__).with_suffix(".rgb")
NS = 1_000_000_000
# Minimum headroom before the test zero and interval between candidate targets.
TESTS = {"quick": (13, 15), "minute": (65, 60), "build": (305, 60)}


def target_for(mode, now):
    if mode in TESTS:
        lead, grid = TESTS[mode]
        return (int(now + lead) // grid + 1) * grid
    if mode != "live":
        raise ValueError("Unknown countdown mode")
    local = datetime.fromtimestamp(now, PACIFIC)
    # Starting again just after midnight joins the show already in progress.
    year = local.year if (local.month, local.day) == (1, 1) and local.hour < 6 else local.year + 1
    return int(datetime(year, 1, 1, tzinfo=PACIFIC).timestamp())


def frame_index(tick):
    """Map a signed, zero-relative tick to the finite show or one of its loops."""
    if tick < -BUILD * FPS:
        return tick % (DAY * FPS)
    if tick >= FINALE * FPS:
        return (ORIGIN + FINALE) * FPS + (tick - FINALE * FPS) % (PARTY * FPS)
    return ORIGIN * FPS + tick


def window(target, pid):
    # Use the same timeline as the physical player, including loop seams.
    position = time.time_ns() * FPS / NS
    tick = int(position) - target * FPS
    data = bytearray(struct.pack(">4sIId", b"RGB1", FPS, pid, position))
    with SHOW.open("rb") as source:
        for n in range(round(1.5 * FPS)):
            source.seek(frame_index(tick + n) * FRAME_BYTES)
            data.extend(source.read(FRAME_BYTES))
    return bytes(data)


def run(target, transmit, report, *, clock=time.time_ns, sleep=time.sleep, until=None):
    """Skip expired frames after a stall. Never accumulate sleep or render time."""
    frames = SHOW.read_bytes()
    if len(frames) != SIZE:
        raise ValueError("Rebuild countdown.rgb for this strand")
    # The GPIO driver builds a native buffer and waits ~31 ms for 1,000 pixels.
    # Refine that estimate from actual calls, excluding initialization and stalls.
    lead = min(35_000_000, PIXEL_COUNT * 35_000)
    previous = None
    epoch = target * NS
    zero_error = None
    while True:
        now = clock() - epoch
        tick = ((now + lead) * FPS + NS // 2) // NS
        if previous is not None:
            tick = max(previous + 1, tick)
            # Preserve an on-the-second downbeat even if the prior call ran late.
            second = (tick // FPS) * FPS
            if previous < second <= tick and tick - second <= 2:
                tick = second
        if until is not None and tick >= until:
            break
        offset = frame_index(tick) * FRAME_BYTES
        packed = bytearray(frames[offset:offset + FRAME_BYTES])
        due = epoch + tick * NS // FPS
        wait = due - lead - clock()
        if wait > 0:
            sleep(wait / NS)
        sent = clock()
        if abs(sent + lead - due) > NS // 4:
            # Wall clock stepped while asleep. Rejoin it immediately.
            previous = None
            continue
        transmit(packed)
        end = clock()
        elapsed = end - sent
        if previous is not None and 0 < elapsed < NS // FPS:
            lead = (lead * 15 + elapsed) // 16
        previous = tick
        if tick % FPS == 0:
            error = round((end - due) / 1e6, 2)
            if tick == 0:
                zero_error = error
            sample = dict(target=target, beat=tick // FPS, finishMs=error, zeroMs=zero_error,
                          driverMs=round(lead / 1e6, 2))
            try:
                temp = report.with_suffix(".tmp")
                temp.write_text(json.dumps(sample))
                temp.replace(report)
            except OSError:
                pass  # Diagnostics must not stop the strand.


if __name__ == "__main__":
    import board
    import neopixel

    strip = neopixel.NeoPixel(board.D18, PIXEL_COUNT, auto_write=False, pixel_order=neopixel.RGB)
    run(int(sys.argv[1]), strip._transmit, Path(sys.argv[2]))
