"""Find installed effects and validate their pre-rendered frame loops."""

import hashlib
import json
import os
from pathlib import Path

from frame_clips import FRAME_TIME, open_clip

ARCHIVE_EFFECTS = {
    "stripes", "lavalamp", "sparkle", "rain", "spin", "rainbowSpiral",
    "galaxy", "spotlight", "xmasflip", "rainbowflip", "rainbowwheel",
    "rainbowSpin", "fire", "twinkle", "waterfall",
}
LEGACY_EFFECTS = {
    "fairy", "shimmer", "rainbowLine", "sparkleWaves", "strobe", "line", "rainbow_ring",
    "rainbow", "rainbowMove", "vertical", "verticalRainbow", "snow", "valentine", "candycane",
}
LEGACY_SCRIPTS = ARCHIVE_EFFECTS | LEGACY_EFFECTS
LIVE_ONLY = {"strobe"}
FALLBACKS = {"rainbowMove": "rainbow_stripes", "verticalRainbow": "rainbow_stripes", "vertical": "line"}


def find_program(script, root):
    archive = os.environ.get("TREE_2025_DIR")
    archive_dirs = [Path(archive).expanduser().resolve()] if archive else [
        root / "Xmas25", root.parent / "Xmas25", root.parent.parent / "XmasCode25",
    ]
    folders = [*archive_dirs, root] if script in ARCHIVE_EFFECTS else [root, *archive_dirs]
    candidates = [folder / (script + ".py") for folder in folders]
    if script in FALLBACKS:
        candidates.append(root / (FALLBACKS[script] + ".py"))
    return next((path for path in candidates if path.is_file()), None)


def clip_key(program, points):
    source = program.read_bytes().replace(b"\r\n", b"\n")
    layout = json.dumps((FRAME_TIME, points), separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(b"legacy-rgb-v1\0" + source + b"\0" + layout).digest()


def cached_loop(script, root, program, points):
    if script in LIVE_ONLY:
        return None
    path = root / "legacy_frames" / (script + ".rgb")
    if not path.is_file():
        return None
    key = clip_key(program, points)
    clip = open_clip(path, key)
    if clip:
        clip[0].close()
        return str(path), key.hex()
    return None
