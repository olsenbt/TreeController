"""Run one effect at a time on the tree's Raspberry Pi."""

from hmac import compare_digest
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import RLock

from flask import Flask, Response, abort, jsonify, request, send_from_directory

from led_map import PIXEL_COUNT, positions_path, read_positions
from frame_output import BLACK, read_frame, write_frame
from spatial_effects import EFFECTS

app = Flask(__name__)
HARDWARE = os.environ.get("TREE_HARDWARE", "gpio")
if HARDWARE == "gpio":
    from flask_cors import CORS
    CORS(app, max_age=600)

ROOT = Path(__file__).resolve().parent
PASSWORD_FILE = ROOT / ".tree_password"
ADMIN_PASSWORD_FILE = ROOT / ".tree_admin_password"
WEB_ROOT = ROOT / "web"


def load_password(variable="TREE_PASSWORD", path=PASSWORD_FILE):
    configured = os.environ.get(variable)
    if configured:
        return configured
    try:
        return path.read_text(encoding="utf-8").rstrip("\r\n") or None
    except FileNotFoundError:
        return None


PASSWORD = load_password()
ADMIN_PASSWORD = load_password("TREE_ADMIN_PASSWORD", ADMIN_PASSWORD_FILE)
ARCHIVE_EFFECTS = {
    "stripes", "lavalamp", "sparkle", "rain", "spin", "rainbowSpiral",
    "galaxy", "spotlight", "xmasflip", "rainbowflip", "rainbowwheel",
    "rainbowSpin", "fire", "twinkle", "waterfall",
}
LEGACY_EFFECTS = {
    "fairy", "shimmer", "rainbowLine", "sparkleWaves", "strobe", "line", "rainbow_ring",
    "rainbow", "rainbowMove", "vertical", "verticalRainbow", "snow", "valentine", "candycane",
}
SPATIAL_EFFECTS = EFFECTS.keys() - {"rainbow"}
ADMIN_EFFECTS = {"map_sweep"}
PALETTES = {
    "vintage": ("ff0000", "0000ff", "00ff00", "ff6600"),
    "ocean": ("0000ff", "00ffff", "0080ff", "4096ff"),
    "redgreenwhite": ("ff0000", "00ff00", "ffffff"),
    "classic": ("ff5100", "0f3bff", "ff0a0a", "ff000d", "31ff26"),
    "red_green": ("00ff00", "ff0000"),
    "red_green_static": ("00ff00", "ff0000"),
    "huskies": ("32006e", "ffc700"),
    "cougars": ("a60f2d", "4d4d4d"),
    "seahawks": ("002244", "69be28"),
    "vikings": ("ffc62f", "4f2683"),
    "warm": ("d7b932",),
}
OFF = {"script": "stop", "state": "ready"}
lock = RLock()
process = None
playback = OFF
runtime = TemporaryDirectory(prefix="tree-effects-")
runtime_path = Path(runtime.name)
frame_path = runtime_path / "output.rgb"
positions = None
controller = Path(os.environ.get("TREE_PYTHON", sys.executable))


def archive_dirs():
    folder = os.environ.get("TREE_2025_DIR")
    if folder:
        return [Path(folder).expanduser().resolve()]
    return [ROOT / "Xmas25", ROOT.parent / "Xmas25", ROOT.parent.parent / "XmasCode25"]


def runtime_dir():
    """Make the current map available in the formats used by the archive scripts."""
    global positions
    if positions is not None:
        return runtime_path

    points = read_positions()
    center_x = sum(x for x, _, _ in points) / PIXEL_COUNT
    center_z = sum(z for _, _, z in points) / PIXEL_COUNT

    def indexed(coords):
        return {index: {"x": x, "y": y, "z": z} for index, (x, y, z) in enumerate(coords)}

    (runtime_path / "led_positions.json").write_text(json.dumps(indexed(points)), encoding="utf-8")
    centered = ((x - center_x, y, z - center_z) for x, y, z in points)
    (runtime_path / "led_positions_centered.json").write_text(json.dumps(indexed(centered)), encoding="utf-8")
    positions = points
    return runtime_path


def current_role():
    header = request.headers.get("Authorization", "")
    supplied = header.removeprefix("Bearer ") if header.startswith("Bearer ") else ""
    supplied = (supplied or request.args.get("password", "")).encode("utf-8")
    if ADMIN_PASSWORD and compare_digest(supplied, ADMIN_PASSWORD.encode("utf-8")):
        return "admin"
    if HARDWARE != "teensy" and PASSWORD and compare_digest(supplied, PASSWORD.encode("utf-8")):
        return "viewer"


def require_auth():
    if not (PASSWORD or ADMIN_PASSWORD):
        abort(503, "Set TREE_PASSWORD or create .tree_password on the Pi.")
    role = current_role()
    if role is None:
        abort(401, "Unauthorized")
    return role


def tree_info():
    return {
        "pixelCount": PIXEL_COUNT,
        "layout": "estimated" if positions_path() is None else "mapped",
    }


def playback_state():
    global process, playback
    if process is not None and process.poll() is not None:
        process = None
        playback = {**playback, "state": "failed"}
    return playback


def stop_process():
    global process
    if process is not None and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=1)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait()
    process = None


def start_effect(script, path, args=(), *, one_shot=False, colors=(), mapped=True, live_input=None):
    global process, playback
    if not path.is_file():
        abort(404, "Effect file is missing on the Pi.")

    effect = request.args.get("effect", script)
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,40}", effect):
        effect = script
    label = request.args.get("label", "")[:60]
    next_state = {"script": script, "effect": effect, "state": "ready"}
    if live_input:
        next_state["input"] = live_input
    if colors:
        next_state["colors"] = list(colors)
        if label:
            next_state["label"] = label

    with lock:
        try:
            directory = runtime_dir() if mapped else ROOT
        except (OSError, ValueError):
            app.logger.exception("Could not load the LED map")
            return "LED map unavailable", 503

        try:
            stop_process()
            process = subprocess.Popen(
                [str(controller), str(ROOT / "effect_runner.py"), str(frame_path), str(path), *args],
                cwd=directory, start_new_session=True,
            )
            try:
                code = process.wait(timeout=5 if one_shot else 0.35)
            except subprocess.TimeoutExpired:
                if one_shot:
                    stop_process()
                    raise
            else:
                if code != 0 or not one_shot:
                    raise RuntimeError(f"Effect exited early with status {code}")
                process = None
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            app.logger.exception("Could not start tree effect %s", script)
            playback = {"script": script, "state": "failed"}
            return "Could not start effect", 500

        if script == "stop":
            resume = playback.get("resume") if playback["script"] == "stop" else playback
            if resume and resume["state"] == "ready":
                next_state["resume"] = resume
        playback = next_state
    return f"{script} started", 200


def request_colors():
    colors = [request.args[name] for name in ("color1", "color2", "color3", "color4", "color5") if request.args.get(name)]
    if any(not re.fullmatch(r"#?[0-9a-fA-F]{6}", color) for color in colors):
        abort(400, "Colors must be six-digit hex values.")
    return tuple(color.lstrip("#").lower() for color in colors)


def write_colors(script, colors):
    return start_effect(script, ROOT / "set_colors.py", colors, one_shot=True, colors=colors, mapped=False)


def turn_off():
    return start_effect("stop", ROOT / "stop.py", one_shot=True, mapped=False)


@app.after_request
def prevent_caching(response):
    response.headers["Cache-Control"] = "no-store"
    return response


@app.route("/test", methods=["GET"])
def test_script():
    return "Connection Successful", 200


@app.route("/verify", methods=["GET"])
def verify_script():
    role = require_auth()
    if request.args.get("format") == "json":
        info = dict(role=role, **tree_info())
        if request.args.get("connect") == "1":
            with lock:
                info.update(playback=playback_state(), liveFrames=True)
                try:
                    runtime_dir()
                except (OSError, ValueError):
                    app.logger.exception("Could not load the LED map during sign-in")
                else:
                    info["positions"] = positions
        return jsonify(info)
    return "Correct Password", 200


@app.route("/status", methods=["GET"])
def status():
    with lock:
        state = playback_state()
        if request.args.get("format") == "json":
            return jsonify({**state, **tree_info(), "liveFrames": True})
        return state["script"] if state["state"] == "ready" else "stop"


@app.route("/set_colors", methods=["GET"])
def set_colors():
    require_auth()
    colors = request_colors()
    return write_colors("set_colors", colors) if colors else turn_off()


@app.route("/set_lights", methods=["GET"])
def set_lights():
    require_auth()
    try:
        rgb = [int(request.args.get(channel, "")) for channel in "rgb"]
    except ValueError:
        abort(400, "RGB values must be integers.")
    if not all(0 <= value <= 255 for value in rgb):
        abort(400, "RGB values must be between 0 and 255.")
    return write_colors("set_lights", ("".join(f"{value:02x}" for value in rgb),))


@app.route("/frame", methods=["GET"])
def frame():
    require_auth()
    data = read_frame(frame_path)
    return Response(data, mimetype="application/octet-stream") if data is not None else ("", 204)


@app.route("/layout", methods=["GET"])
def layout():
    require_auth()
    with lock:
        try:
            runtime_dir()
        except (OSError, ValueError):
            abort(503, "LED map unavailable.")
        return jsonify(positions)


def json_input():
    if request.content_length is None or request.content_length > 32000:
        abort(413, "Frame update is too large.")
    data = request.get_json()
    if not isinstance(data, dict):
        abort(400, "Expected an object.")
    return data


def send_live_frame(mode, data, colors=()):
    global playback
    script = "paint" if mode == "paint" else "set_colors"
    target = runtime_path / (mode + ".rgb")
    write_frame(target, data)
    if playback.get("input") == mode and process and process.poll() is None:
        if colors:
            playback = {**playback, "colors": list(colors)}
        return "", 204
    return start_effect(script, ROOT / "live_input.py", (str(target),),
                        mapped=False, colors=colors, live_input=mode)


@app.route("/paint", methods=["POST"])
def paint():
    require_auth()
    data = json_input()
    changes = data.get("changes", [])
    if (not isinstance(changes, list) or len(changes) > PIXEL_COUNT
            or any(not isinstance(change, list) or len(change) != 4
                   or any(type(value) is not int for value in change)
                   or not 0 <= change[0] < PIXEL_COUNT
                   or any(not 0 <= value <= 153 for value in change[1:])
                   for change in changes)):
        abort(400, "Invalid LED changes.")
    if not changes and data.get("clear") is not True:
        abort(400, "Provide changes or clear the strand.")
    with lock:
        if data.get("clear") is True:
            base = BLACK
        elif playback.get("input") == "paint":
            base = read_frame(runtime_path / "paint.rgb") or BLACK
        else:
            base = read_frame(frame_path) or BLACK
        painted = bytearray(base)
        for index, red, green, blue in changes:
            painted[index * 3:index * 3 + 3] = bytes((red, green, blue))
        return send_live_frame("paint", painted)


@app.route("/palette", methods=["POST"])
def live_palette():
    require_auth()
    colors = json_input().get("colors")
    if (not isinstance(colors, list) or not 1 <= len(colors) <= 5
            or any(not isinstance(color, str) or not re.fullmatch(r"[0-9a-fA-F]{6}", color)
                   for color in colors)):
        abort(400, "Provide one to five hex colors.")
    pattern = b"".join(bytes(int(channel * .1) for channel in bytes.fromhex(color)) for color in colors)
    data = (pattern * ((PIXEL_COUNT + len(colors) - 1) // len(colors)))[:len(BLACK)]
    with lock:
        return send_live_frame("palette", data, colors)


@app.route("/set_gradient", methods=["GET"])
def set_gradient():
    require_auth()
    colors = request_colors()
    if not colors:
        abort(400, "Provide at least one color.")
    return start_effect("set_gradient", ROOT / "gradient.py", colors, one_shot=True, colors=colors)


@app.route("/run_script", methods=["GET"])
def run_script():
    role = require_auth()
    script = request.args.get("script", "")
    if script in ADMIN_EFFECTS and role != "admin":
        abort(403, "Developer access required.")
    if script == "stop":
        return turn_off()
    if script == "paint":
        with lock:
            data = read_frame(runtime_path / "paint.rgb")
            if data is None:
                abort(404, "No saved painting.")
            return send_live_frame("paint", data)
    if script in PALETTES:
        return write_colors(script, PALETTES[script])
    if script in SPATIAL_EFFECTS:
        return start_effect(script, ROOT / "spatial_effects.py", (script, "--positions", "led_positions.json"))

    archive = archive_dirs()
    if script in ARCHIVE_EFFECTS:
        directories = [*archive, ROOT]
    elif script in LEGACY_EFFECTS:
        directories = [ROOT, *archive]
    else:
        abort(404, "Unknown effect.")

    for directory in directories:
        candidate = directory / (script + ".py")
        if candidate.is_file():
            return start_effect(script, candidate)

    if script == "rainbow":
        return start_effect(script, ROOT / "spatial_effects.py", ("rainbow",), mapped=False)
    if script in {"rainbowMove", "verticalRainbow"}:
        return start_effect(script, ROOT / "rainbow_stripes.py")
    if script == "vertical":
        return start_effect(script, ROOT / "line.py")
    abort(404, "Effect file is missing on the Pi.")


@app.route("/", defaults={"asset": "index.html"})
@app.route("/<path:asset>")
def web_app(asset):
    return send_from_directory(WEB_ROOT, asset)


if __name__ == "__main__":
    local_service = Path("/etc/systemd/system/tree-controller-local.service")
    if ("TREE_HARDWARE" not in os.environ and local_service.is_file()
            and f"WorkingDirectory={ROOT}" in local_service.read_text().splitlines()):
        subprocess.run(["systemctl", "start", local_service.name], check=True)
        print("Local tree controller running on port 8000.")
        raise SystemExit(0)
    if HARDWARE == "teensy" and not ADMIN_PASSWORD:
        raise SystemExit("Set TREE_ADMIN_PASSWORD or create .tree_admin_password before starting the local controller.")
    if not (PASSWORD or ADMIN_PASSWORD):
        raise SystemExit("Set TREE_PASSWORD or create .tree_password before starting the tree controller.")
    local = HARDWARE == "teensy"
    ssl_context = None if local else (
            "/etc/letsencrypt/live/bennettolsen.us/fullchain.pem",
            "/etc/letsencrypt/live/bennettolsen.us/privkey.pem",
    )
    app.run(host="0.0.0.0", port=8000 if local else 5000, ssl_context=ssl_context)
