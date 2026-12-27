"""Run one effect at a time on the tree's Raspberry Pi."""

from hashlib import sha256
from hmac import compare_digest
from functools import lru_cache
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import RLock, Timer
from time import monotonic, time_ns
from urllib.parse import urlencode

from flask import Flask, Response, abort, jsonify, request, send_from_directory

import countdown
import tree_sessions
from advent_effects import EFFECTS as ADVENT_EFFECTS
from alien_effects import EFFECTS as ALIEN_EFFECTS
from led_map import PIXEL_COUNT, positions_path, read_positions, write_legacy_maps
from frame_clips import FRAME_BYTES, FRAME_TIME, performance_args, preview_window, write_clip
from frame_output import BLACK, read_frame, write_frame
from gathering_effect import SCRIPT as GATHERING_EFFECT
from gathering_session import StationUnavailable, Workshop, read_config
from jurassic_effect import SCRIPT as JURASSIC_EFFECT
from jurassic_session import Park, StationBusy
from legacy_effects import LEGACY_SCRIPTS, cached_loop, find_program
from marvel_effects import EFFECTS as MARVEL_EFFECTS
from seattle_link import install_seattle_link
from seasonal_effects import EFFECTS as SEASONAL_EFFECTS
from spatial_effects import BRIGHTNESS, EFFECTS

app = Flask(__name__)
HARDWARE = os.environ.get("TREE_HARDWARE", "gpio")
if HARDWARE == "gpio":
    from flask_cors import CORS
    CORS(app, max_age=600)
else:
    @app.after_request
    def allow_hosted_controller(response):
        origin = request.headers.get("Origin")
        allowed = {"https://olsenbt.github.io", "https://api.bennettolsen.us"}
        if origin in allowed:
            response.vary.add("Origin")
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
            if request.headers.get("Access-Control-Request-Private-Network") == "true":
                response.headers["Access-Control-Allow-Private-Network"] = "true"
        return response

ROOT = Path(__file__).resolve().parent
PASSWORD_FILE = ROOT / ".tree_password"
ADMIN_PASSWORD_FILE = ROOT / ".tree_admin_password"
SESSION_KEY_FILE = ROOT / ".tree_session_key"
WEB_ROOT = ROOT / "web"
PRIVATE_ADVENT = ROOT / "private_advent"
ISAAC = ROOT / "isaac"
if HARDWARE == "gpio":
    install_seattle_link(app, ROOT)


@lru_cache(maxsize=1)
def private_gift():
    try:
        return json.loads((PRIVATE_ADVENT / "gift.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


@lru_cache(maxsize=1)
def private_scripts():
    gift = private_gift()
    return {entry["script"] for entry in gift["characters"]} if gift else set()


@lru_cache(maxsize=1)
def isaac_scripts():
    try:
        count = len(json.loads((ISAAC / "profiles.json").read_text(encoding="utf-8")))
    except FileNotFoundError:
        return set()
    return {f"private_advent_{index:02d}" for index in range(count)}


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
PASSWORDS = {"admin": ADMIN_PASSWORD, "viewer": PASSWORD if HARDWARE != "teensy" else None}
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
countdown_report = runtime_path / "countdown.json"
preview_marker = runtime_path / "preview.json"
studio_path = runtime_path / "studio.rgb"
studio_clip = None
gathering = Workshop(runtime_path / "gathering.json")
park = None
positions = None
controller = Path(os.environ.get("TREE_PYTHON", sys.executable))


def runtime_dir():
    """Make the current map available in the formats used by the archive scripts."""
    global positions
    if positions is not None:
        return runtime_path

    points = read_positions()
    write_legacy_maps(points, runtime_path)
    positions = points
    return runtime_path


def bearer_credential():
    header = request.headers.get("Authorization", "")
    return header.removeprefix("Bearer ") if header.startswith("Bearer ") else ""


def password_role(supplied):
    encoded = supplied.encode("utf-8")
    for role, expected in PASSWORDS.items():
        if expected and compare_digest(encoded, expected.encode("utf-8")):
            return role


def current_role():
    bearer = bearer_credential()
    role = password_role(bearer or request.args.get("password", ""))
    if role or not bearer:
        return role
    try:
        return tree_sessions.read(SESSION_KEY_FILE, bearer, PASSWORDS)
    except (OSError, ValueError):
        app.logger.exception("Could not verify the remembered tree sign-in")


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


def start_effect(script, path, args=(), *, one_shot=False, colors=(), mapped=True, live_input=None, legacy=False,
                 marvel_scope=None, studio=None, schedule=None):
    global process, playback
    if not path.is_file():
        abort(404, "Effect file is missing on the Pi.")

    effect = request.args.get("effect", script)
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,40}", effect):
        effect = script
    label = request.args.get("label", "")[:60]
    next_state = {"script": script, "effect": effect, "state": "ready"}
    if schedule:
        next_state.update(schedule)
    if studio:
        next_state.update(effect=studio["effect"], label=studio["label"])
    if marvel_scope:
        next_state["marvelScope"] = marvel_scope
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
            if legacy and PIXEL_COUNT >= 750:
                clip = cached_loop(script, ROOT, path, positions)
                if clip:
                    path, args = ROOT / "frame_clips.py", clip
            stop_process()
            preview_marker.unlink(missing_ok=True)
            process = subprocess.Popen(
                [str(controller), str(ROOT / "effect_runner.py"), str(frame_path), str(path), *args],
                cwd=directory, start_new_session=True,
                env={**os.environ, "TREE_PREVIEW_MARKER": str(preview_marker)},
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
        if request.args.get("remember") == "1" and password_role(bearer_credential()) == role:
            try:
                info["session"] = tree_sessions.issue(SESSION_KEY_FILE, role, PASSWORDS[role])
            except (OSError, ValueError):
                app.logger.exception("Could not save the remembered tree sign-in")
        if request.args.get("connect") == "1":
            info["privateAdvent"] = private_gift()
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


@app.route("/countdown", methods=["GET", "POST"])
def new_year():
    role = require_auth()
    if request.method == "GET":
        try:
            timing = json.loads(countdown_report.read_text())
        except (OSError, ValueError):
            timing = None
        synced = Path("/run/systemd/timesync/synchronized").exists()
        return jsonify(timing=timing, synchronized=synced, nowMs=time_ns() // 1_000_000)
    mode = request.args.get("mode", "live")
    if mode != "live" and role != "admin":
        abort(403, "Developer access required.")
    if mode != "live" and mode not in countdown.TESTS:
        abort(400, "Unknown test duration.")
    if not countdown.SHOW.is_file() or countdown.SHOW.stat().st_size != countdown.SIZE:
        abort(503, "Countdown frames missing for this tree.")
    with lock:
        target = countdown.target_for(mode, time_ns() / countdown.NS)
        result = start_effect("countdown", ROOT / "countdown.py", (str(target), str(countdown_report)),
                              mapped=False, schedule=dict(target=target, mode=mode))
        if result[1] != 200:
            return result
        return jsonify(playback)


@app.route("/frame", methods=["GET"])
def frame():
    require_auth()
    data = None
    if request.args.get("window") == "1":
        with lock:
            if process and process.poll() is None:
                if playback.get("script") == "countdown":
                    data = countdown.window(playback["target"], process.pid)
                else:
                    data = preview_window(preview_marker, process.pid)
    if data is None:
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


def play_studio():
    return start_effect("studio", ROOT / "frame_clips.py", (str(studio_path), studio_clip["key"]),
                        mapped=False, studio=studio_clip)


@app.route("/studio", methods=["POST"])
def upload_studio():
    """Accept one bounded loop in physical pixel order. Only the Pi sets output brightness."""
    global studio_clip
    require_auth()
    if request.mimetype != "application/octet-stream":
        abort(415)
    sizes = {round(seconds / FRAME_TIME) * FRAME_BYTES for seconds in (4, 8, 12)}
    if request.content_length not in sizes:
        abort(413, "Expected a 4, 8 or 12 second RGB loop for this tree.")
    label = request.args.get("label", "").strip()
    if not label or len(label) > 40 or not label.isprintable():
        abort(400, "Invalid effect name.")
    data = request.get_data(cache=False)
    if len(data) != request.content_length:
        abort(400, "Incomplete RGB loop.")
    packed = memoryview(data.translate(BRIGHTNESS))
    key = sha256(packed).digest()
    with lock:
        write_clip(studio_path, key, (packed[i:i + FRAME_BYTES] for i in range(0, len(packed), FRAME_BYTES)))
        studio_clip = dict(key=key.hex(), effect="studio-" + key.hex()[:24], label=label)
        result = play_studio()
        if result[1] != 200:
            return result
        return jsonify(playback)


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
    return run_effect(script)


PERFORMANCES = {"starfall", "undertow", "glass_cathedral", "firebird", "grand_tour"}


def run_effect(script):
    if script in PERFORMANCES:
        try:
            seconds = int(request.args.get("start", 0))
            if not 0 <= seconds < 3600:
                raise ValueError
        except ValueError:
            abort(400, "Invalid start time.")
        try:
            args = performance_args(ROOT / "performances.rgb", script, seconds)
        except (OSError, ValueError, KeyError, TypeError):
            abort(503, "Show or cue unavailable for this tree.")
        return start_effect(script, ROOT / "frame_clips.py", args, mapped=False)
    if script == "stop":
        return turn_off()
    if script == "studio":
        with lock:
            if not studio_clip or request.args.get("effect") != studio_clip["effect"]:
                abort(404, "Studio loop replaced. Send the effect again.")
            return play_studio()
    if script == "paint":
        with lock:
            data = read_frame(runtime_path / "paint.rgb")
            if data is None:
                abort(404, "No saved painting.")
            return send_live_frame("paint", data)
    if script in PALETTES:
        return write_colors(script, PALETTES[script])
    if script in ALIEN_EFFECTS:
        return start_effect(script, ROOT / "alien_effects.py", (script, "--positions", "led_positions.json"))
    if script in MARVEL_EFFECTS:
        return run_marvel(script)
    if script == GATHERING_EFFECT:
        with lock:
            gathering.write()
            return start_gathering()
    if script == JURASSIC_EFFECT:
        with lock:
            return start_park(playback_state())
    if script in ADVENT_EFFECTS:
        return start_effect(script, ROOT / "advent_effects.py", (script, "--positions", "led_positions.json"))
    if script in SEASONAL_EFFECTS:
        return start_effect(script, ROOT / "seasonal_effects.py", (script, "--positions", "led_positions.json"))
    if script in private_scripts():
        return start_effect(script, PRIVATE_ADVENT / "light_show.py", (script, "--positions", "led_positions.json"))
    if script in isaac_scripts():
        return start_effect(script, ISAAC / "light_show.py", (script, "--positions", "led_positions.json"))
    if script in SPATIAL_EFFECTS:
        return start_effect(script, ROOT / "spatial_effects.py", (script, "--positions", "led_positions.json"))

    if script not in LEGACY_SCRIPTS:
        abort(404, "Unknown effect.")

    program = find_program(script, ROOT)
    if program:
        return start_effect(script, program, legacy=True)
    if script == "rainbow":
        return start_effect(script, ROOT / "spatial_effects.py", ("rainbow",), mapped=False)
    abort(404, "Effect file is missing on the Pi.")


def start_gathering():
    return start_effect(GATHERING_EFFECT, ROOT / "gathering_effect.py",
                        (str(gathering.path), "--positions", "led_positions.json"))


def expire_gathering(epoch):
    with lock:
        if playback.get("script") != GATHERING_EFFECT or gathering.epoch != epoch:
            return
        now = monotonic()
        remaining = [station[1] - now for station in gathering.stations if station and station[1] > now]
        if remaining:
            schedule_gathering_expiry(epoch, max(remaining) + .15)
            return
        if gathering.display or gathering.resume is None:
            return
        restore_effect(gathering.resume)


def restore_effect(previous):
    script = previous.get("script", "stop")
    params = {"effect": previous.get("effect", script), "label": previous.get("label", "")}
    with app.test_request_context("/run_script?" + urlencode(params)):
        try:
            if script in {"set_colors", "set_lights", "set_gradient"} and previous.get("colors"):
                if script == "set_gradient":
                    result = start_effect(script, ROOT / "gradient.py", previous["colors"], one_shot=True, colors=previous["colors"])
                else:
                    result = write_colors(script, previous["colors"])
            else:
                result = run_effect(script)
            if isinstance(result, tuple) and result[1] >= 400:
                turn_off()
        except Exception:
            app.logger.exception("Could not restore the previous tree effect")
            turn_off()


def schedule_gathering_expiry(epoch, seconds=12.2):
    timer = Timer(seconds, expire_gathering, (epoch,))
    timer.daemon = True
    timer.start()


@app.route("/gathering", methods=["POST"])
def gathering_input():
    global gathering
    require_auth()
    data = json_input()
    with lock:
        current = playback_state()
        running = current["script"] == GATHERING_EFFECT and current["state"] == "ready"
        try:
            if not running:
                if data.get("command") != "join":
                    abort(409, "The lightsaber workshop is no longer on the tree.")
                gathering = Workshop(gathering.path)
                gathering.resume = current.copy()
                previous = read_frame(frame_path) if current["script"] != "stop" else None
                previous_path = runtime_path / "gathering-previous.rgb"
                if previous is not None:
                    previous_path.write_bytes(previous)
                else:
                    previous_path.unlink(missing_ok=True)
                initial = gathering.dispatch(data)
                _, status = start_gathering()
                if status != 200:
                    abort(status, "Could not start the workshop.")
                schedule_gathering_expiry(gathering.epoch)
                return jsonify(initial)
            empty = gathering.empty(monotonic())
            snapshot = gathering.dispatch(data)
            if data.get("command") == "leave" and gathering.empty(monotonic()):
                expire_gathering(gathering.epoch)
            elif data.get("command") == "join" and empty:
                schedule_gathering_expiry(gathering.epoch)
            return jsonify(snapshot)
        except ValueError as error:
            abort(400, str(error))
        except StationUnavailable as error:
            abort(409, str(error))


def start_park(previous, operator=None):
    global park
    now = monotonic()
    if operator or not park or not park.state['ambient']:
        park = Park(runtime_path / 'jurassic.json', now)
    park.resume = previous if previous['script'] != JURASSIC_EFFECT else OFF
    if operator:
        park.join(operator, now)
    else:
        park.owner = None
        park.state['ambient'] = park.state['ambient'] or 'nublar'
    park.write(now)
    result = start_effect(JURASSIC_EFFECT,ROOT / 'jurassic_effect.py',(str(park.path),'--positions','led_positions.json'))
    if result[1] == 200:
        park.runner = object()
        schedule_park(park, park.runner)
    return result


def schedule_park(current, runner):
    timer = Timer(.30, tick_park, (current, runner))
    timer.daemon = True
    timer.start()


def tick_park(current, runner):
    with lock:
        if current is not park or runner is not current.runner or playback.get('script') != JURASSIC_EFFECT or playback_state()['state'] != 'ready':
            return
        now = monotonic()
        if current.owner and current.expires <= now:
            current.owner = None
            current.room = None
        if not current.keep_running:
            restore_effect(current.resume or OFF)
            return
        current.tick(now)
        current.write(now)
    schedule_park(current,runner)


@app.route('/jurassic',methods=['POST'])
def jurassic_command():
    require_auth()
    data = json_input()
    command, token = data.get('command'), data.get('token')
    if not isinstance(command,str) or len(command)>32 or not isinstance(token,str) or len(token)!=32:
        abort(400,'Invalid park request.')
    with lock:
        now = monotonic()
        current = playback_state()
        running = park and current['script']==JURASSIC_EFFECT and current['state']=='ready'
        try:
            if command == 'join':
                if running:
                    park.join(token,now)
                else:
                    _, status = start_park(current,token)
                    if status != 200:
                        abort(status,'Could not start the park renderer.')
                    now = monotonic()
            elif not running:
                abort(409,'The park is no longer on the selected tree.')
            else:
                park.authorized(token,now)
                if command == 'leave':
                    park.owner = None
                    park.room = None
                    if not park.keep_running:
                        restore_effect(park.resume or OFF)
                else:
                    park.tick(now)
                    park.command(command,data,now)
                    if command != 'sync':
                        park.write(now)
                    if command == 'night' and data.get('compact') is True:
                        return jsonify(accepted=True)
            return jsonify(park.snapshot(now))
        except StationBusy as error:
            abort(409,str(error))
        except ValueError as error:
            abort(400,str(error))


@app.route('/jurassic/audio',methods=['POST'])
def jurassic_audio():
    token = json_input().get('token')
    if not isinstance(token,str) or not re.fullmatch(r'[a-zA-Z0-9_-]{24}',token):
        abort(404,'Audio room unavailable.')
    with lock:
        if not park or not park.room or playback.get('script') != JURASSIC_EFFECT or not compare_digest(token,park.room):
            abort(404,'Audio room unavailable.')
        return jsonify(park.snapshot(monotonic(),audio=True))


@app.route("/gathering/collection", methods=["GET", "POST"])
def gathering_collection():
    require_auth()
    vault = request.args.get("vault", "")
    if not re.fullmatch(r"[a-f0-9]{32}", vault):
        abort(400, "A household vault identifier is required.")
    folder = ROOT / ".gathering_vaults"
    target = folder / (vault + ".json")
    if request.method == "GET":
        try:
            return jsonify(json.loads(target.read_text(encoding="utf-8")))
        except FileNotFoundError:
            return jsonify([])
    items = json_input().get("items")
    if not isinstance(items, list) or len(items) > 32:
        abort(400, "A household vault can hold up to 32 sabers.")
    try:
        entries = []
        identifiers = set()
        for item in items:
            if not isinstance(item, dict):
                raise ValueError("Invalid saber record.")
            identifier, name, owner, created = (item.get(key) for key in ("id", "name", "owner", "created"))
            if (not isinstance(identifier, str) or not re.fullmatch(r"[a-f0-9]{32}", identifier) or identifier in identifiers
                    or not isinstance(name, str) or not 1 <= len(name) <= 40 or not isinstance(owner, str) or not 1 <= len(owner) <= 30
                    or not isinstance(created, str) or len(created) > 32):
                raise ValueError("Invalid saber record.")
            entries.append(dict(id=identifier, name=name, owner=owner, created=created, version=2,
                                favorite=item.get("favorite") is True, config=read_config(item.get("config"))))
            identifiers.add(identifier)
    except ValueError as error:
        abort(400, str(error))
    with lock:
        folder.mkdir(mode=0o700, exist_ok=True)
        temp = target.with_suffix(".tmp")
        temp.write_text(json.dumps(entries, ensure_ascii=False), encoding="utf-8")
        temp.replace(target)
    return jsonify(entries)


def run_marvel(script):
    scope = request.args.get("marvel_scope", "")
    if scope and not re.fullmatch(r"[a-zA-Z0-9-]{8,64}", scope):
        abort(400, "Invalid session identifier.")
    clear = request.args.get("marvel_clear") == "1"
    masked = request.args.get("marvel_mask") == "1"
    if (clear or masked or script in {"marvel_snap", "marvel_restore"}) and not scope:
        abort(400, "A S.H.I.E.L.D. session is required.")
    path = ROOT / "marvel_effects.py"
    args = (script, "--positions", "led_positions.json")
    with lock:
        if clear and playback.get("marvelScope") != scope:
            return "", 204
        return start_effect(script, path, (*args, "--masked") if masked else args,
                            marvel_scope=scope if masked or script in {"marvel_snap", "marvel_restore"} else None)


@app.route("/private_advent/<path:asset>")
def private_advent_media(asset):
    require_auth()
    return send_from_directory(PRIVATE_ADVENT / "media", asset)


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
