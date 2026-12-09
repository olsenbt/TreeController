"""Keep both workshop stations and their shared animation in one tree process."""

import json
from math import hypot, isfinite
import re
from secrets import choice
from time import monotonic
from uuid import uuid4

from gathering_effect import BLADES, CRYSTALS, DEFAULT, DISPLAY, FORCE, GESTURES, SEQUENCES, SETTINGS, SIGNATURES, STYLES, TRANSIENTS, player

LEASE_SECONDS = 12
MODES = ("free", "five", "timed", "sides")


def scalars(values, defaults):
    if not isinstance(values, dict):
        raise ValueError("Invalid energy settings.")
    result = {}
    for key, fallback in defaults.items():
        value = values.get(key, fallback)
        if type(value) not in (float, int) or not 0 <= value <= 1 or not isfinite(value):
            raise ValueError("Energy settings must be between 0 and 1.")
        result[key] = value
    return result


def read_display(values):
    if not isinstance(values, dict) or values.get("style", "living") not in STYLES or type(values.get("reduced", True)) is not bool:
        raise ValueError("Invalid display settings.")
    settings = scalars(values, {name: value for name, value in DISPLAY.items() if name not in {"style", "reduced"}})
    return dict(settings, style=values.get("style", "living"), reduced=values.get("reduced", True))


def read_parts(parts, fallback):
    if not isinstance(parts, list) or len(parts) not in (5, 8) or any(type(value) is not int or not 0 <= value <= 4 for value in parts):
        raise ValueError("Invalid saber components.")
    return parts + fallback[len(parts):]


def read_config(config):
    if not isinstance(config, dict):
        raise ValueError("Choose a saber configuration.")
    crystal, secondary, blade, parts = (config.get(key) for key in ("crystal", "secondary", "blade", "parts"))
    family = config.get("family", 0)
    signature = config.get("signature", "")
    if (not isinstance(crystal, str) or crystal not in CRYSTALS
            or not isinstance(secondary, str) or secondary not in CRYSTALS
            or blade not in BLADES or type(family) is not int or not 0 <= family <= 4
            or signature not in ("", *SIGNATURES)):
        raise ValueError("Invalid saber components.")
    return dict(crystal=crystal, secondary=secondary, blade=blade, family=family, signature=signature,
                parts=read_parts(parts, DEFAULT["parts"]), secondaryParts=read_parts(config.get("secondaryParts", DEFAULT["secondaryParts"]), DEFAULT["secondaryParts"]),
                settings=scalars(config.get("settings", SETTINGS), SETTINGS), secondarySettings=scalars(config.get("secondarySettings", SETTINGS), SETTINGS))


class StationUnavailable(Exception):
    pass


class Workshop:
    def __init__(self, path):
        self.path = path
        self.epoch = uuid4().hex
        self.stations = [None, None]
        self.players = [player(), player({**DEFAULT, "crystal": "red"})]
        self.events = []
        self.duel = False
        self.display_slot = 0
        self.display = None
        self.scene = "entrance"
        self.entered = monotonic()
        self.notice = None
        self.arena = None
        self.resume = None
        self.last_strike = [{}, {}]

    def write(self):
        temporary = self.path.with_suffix(".tmp")
        state = dict(players=self.players, events=self.events, duel=self.duel, display_slot=self.display_slot,
                     display=self.display, entered=self.entered, scene=self.scene)
        if self.arena and self.arena["mode"] in {"five", "sides"}:
            state["duel_health"] = [max(.16, 1 - score / (6 if self.arena["mode"] == "five" else 9)) for score in reversed(self.arena["score"])]
        temporary.write_text(json.dumps(state), encoding="utf-8")
        temporary.replace(self.path)

    def snapshot(self, now):
        occupied = [bool(station and station[1] > now) for station in self.stations]
        round_state = None
        if self.arena:
            round_state = {key: self.arena[key] for key in ("code", "mode", "names", "ready", "score", "stamina", "energy", "winner")}
            round_state["seconds"] = max(0, self.arena["end"] - now) if self.arena["end"] else None
            round_state["countdown"] = max(0, self.arena["start"] - now) if self.arena["start"] else None
            round_state["playing"] = self.arena["playing"]
            round_state["sabers"] = [entry["config"]["crystal"] for entry in self.players]
        return dict(epoch=self.epoch, duel=self.duel, active=[entry["active"] for entry in self.players],
                    occupied=occupied, notice=self.notice, arena=round_state, display=bool(self.display))

    def empty(self, now):
        return all(not station or station[1] <= now for station in self.stations)

    def note(self, kind):
        self.notice = dict(kind=kind, id=uuid4().hex)

    @staticmethod
    def station(data):
        slot, token = data.get("slot"), data.get("token")
        if type(slot) is not int or slot not in (0, 1) or not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{32}", token):
            raise ValueError("Choose a workshop station.")
        return slot, token

    def dispatch(self, data):
        now = monotonic()
        slot, token = self.station(data)
        command = data.get("command")
        station = self.stations[slot]
        outcome = None
        changed = False
        if command == "join":
            config = read_config(data.get("config"))
            if station and station[1] > now and station[0] != token:
                raise StationUnavailable("That station is in use. Try the other station.")
            if slot == 0 and self.arena and (not station or station[0] != token):
                self.close_arena()
            other = self.stations[1 - slot]
            if slot == 1 and (not self.arena or data.get("room") != self.arena["code"]):
                raise StationUnavailable("Enter the room code from Player 1.")
            if other and other[0] == token:
                self.stations[1 - slot] = None
            if slot == 1:
                self.duel = True
            elif not self.duel:
                self.display_slot = slot
            if not self.display or self.display_slot != slot:
                self.players[slot]["config"] = config
            if slot == 1 and self.arena:
                self.arena["names"][1] = self.name(data, "Player 2")
        elif data.get("epoch") != self.epoch or not station or station[0] != token or station[1] <= now:
            raise StationUnavailable("This station was disconnected. Join the workshop again.")
        elif command == "leave":
            self.stations[slot] = None
            self.players[slot]["upright"] = 0
            if slot == 0:
                self.close_arena()
            self.tick_arena(now)
            self.write()
            return self.snapshot(now)
        else:
            changed = self.tick_arena(now)
            if slot == 1 and self.stations[slot] is None:
                self.write()
                raise StationUnavailable("The host closed the duel room.")
            if command != "sync":
                outcome = self.apply(slot, command, data, now)
        self.stations[slot] = (token, now + LEASE_SECONDS)
        changed = self.tick_arena(now) or changed
        if command != "sync" or changed:
            self.write()
        result = self.snapshot(now)
        action = data.get("action")
        if command in ("gesture", "force", "sequence") and type(action) is int:
            result["action"] = dict(id=action, accepted=outcome is None, reason=outcome)
        return result

    def apply(self, slot, command, data, now):
        entry = self.players[slot]
        if command == "config":
            entry["config"] = read_config(data.get("config"))
            self.scene = "saber"
            self.display = None
        elif command in ("crystal", "confirm", "part", "assemble"):
            config = read_config(data.get("config"))
            part = data.get("part", 0)
            if type(part) is not int or not 0 <= part < 8:
                raise ValueError("Invalid component position.")
            entry.update(config=config, active=False, changed=None)
            if command in ("crystal", "confirm"):
                entry["fitted"] = 0
            elif command == "part":
                entry["fitted"] = min(8, entry["fitted"] + 1)
            self.scene = "saber"
            self.display = None
            kind = "preview" if command == "crystal" else command
            self.events = [event for event in self.events if event["kind"] not in TRANSIENTS]
            self.events.append(dict(kind=kind, time=now, crystal=config["crystal"], part=part))
        elif command in ("ignite", "retract", "display"):
            active = command != "retract"
            self.scene = "saber"
            if entry["active"] != active:
                entry.update(active=active, changed=now, upright=0, ceremony=data.get("ceremony") is True and command == "ignite")
            if command == "display":
                self.display = read_display(data.get("display", DISPLAY))
                entry["ceremony"] = False
                self.display_slot = slot
                self.duel = False
                self.events.clear()
            elif command == "retract":
                self.display = None
        elif command == "duel":
            self.duel = True
            self.scene = "saber"
            self.events.clear()
        elif command in ("duel_create", "duel_ready", "duel_rematch"):
            self.lobby(slot, command, data, now)
        elif command == "duel_leave" and slot == 0:
            self.close_arena()
        elif command == "upright":
            entry["upright"] = now + 1.8 if entry["active"] else 0
        elif command == "orientation":
            value = data.get("angle")
            if type(value) not in (float, int) or not -3.142 <= value <= 3.142:
                raise ValueError("Invalid orientation angle.")
            entry["orientation"] = value
        elif command in ("gesture", "force", "sequence"):
            angle = data.get("angle")
            if type(angle) in (int, float) and -3.142 <= angle <= 3.142:
                entry["orientation"] = angle
            return self.trigger(slot, command, data, now)
        else:
            raise ValueError("Unknown workshop action.")

    @staticmethod
    def name(data, fallback):
        name = data.get("name")
        return name.strip()[:30] or fallback if isinstance(name, str) else fallback

    def close_arena(self):
        if self.arena:
            self.arena = None
            self.duel = False
            self.stations[1] = None
            self.events.clear()
            self.note("room_closed")

    def lobby(self, slot, command, data, now):
        if command == "duel_create":
            mode = data.get("mode")
            if slot != 0 or mode not in MODES:
                raise ValueError("Player 1 must select a duel mode.")
            if self.arena:
                raise ValueError("Leave the current room before creating a new one.")
            code = "".join(choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))
            self.arena = dict(code=code, mode=mode, names=[self.name(data, "Player 1"), "Player 2"], ready=[False, False])
            self.duel = True
            self.scene = "saber"
            self.display = None
            self.events.clear()
        elif not self.arena:
            raise ValueError("Create or join a room first.")
        if command in ("duel_create", "duel_rematch"):
            if command == "duel_rematch" and self.arena["winner"] is None:
                return
            self.events.clear()
            self.arena.update(ready=[False, False], playing=False, winner=None, score=[0, 0], stamina=[1., 1.], energy=[1., 1.], start=None, end=None, tick=now)
        else:
            if self.arena["playing"] or self.arena["winner"] is not None:
                return
            self.arena["ready"][slot] = True
            if all(self.arena["ready"]) and self.arena["start"] is None:
                self.arena["start"] = now + 3
                self.note("countdown")

    def tick_arena(self, now):
        arena = self.arena
        if not arena:
            return False
        host = self.stations[0]
        if not host or host[1] <= now:
            self.close_arena()
            return True
        if not all(station and station[1] > now for station in self.stations):
            for slot, station in enumerate(self.stations):
                if not station or station[1] <= now:
                    arena["ready"][slot] = False
            if arena["playing"] or arena["start"] is not None:
                arena.update(playing=False, start=None, end=None, ready=[False, False], score=[0, 0], stamina=[1., 1.], energy=[1., 1.])
                self.events.clear()
                self.note("opponent_left")
                return True
        if arena["start"] is not None and now >= arena["start"]:
            end = now + 60 if arena["mode"] == "timed" else None
            arena.update(playing=True, start=None, end=end, tick=now)
            for entry in self.players:
                entry.update(active=True, changed=now, ceremony=False)
            self.note("round")
            return True
        if not arena["playing"]:
            return False
        since = now - arena["tick"]
        arena["tick"] = now
        arena["stamina"] = [min(1, amount + since * .31) for amount in arena["stamina"]]
        arena["energy"] = [min(1, amount + since * .16) for amount in arena["energy"]]
        if arena["mode"] == "free":
            return False
        for event in self.events:
            if event.get("score") and not event.get("matched") and now - event["time"] >= .59:
                event["matched"] = True
                arena["score"][event["slot"]] += 1
                self.note("hit")
        score = arena["score"]
        timed = arena["end"] is not None and now >= arena["end"]
        if timed or (arena["mode"] != "timed" and max(score) >= (5 if arena["mode"] == "five" else 8)):
            winner = score.index(max(score)) if score[0] != score[1] else -1
            arena.update(playing=False, winner=winner, end=None)
            self.note("victory")
            if winner >= 0:
                self.events.append(dict(kind="victory", time=now, crystal=self.players[winner]["config"]["crystal"]))
            return True
        return False

    def trigger(self, slot, command, data, now):
        kind = data.get("kind")
        allowed = GESTURES if command == "gesture" else FORCE if command == "force" else SEQUENCES
        if not isinstance(kind, str) or kind not in allowed:
            raise ValueError("Unknown workshop effect.")
        entry = self.players[slot]
        strength, direction = data.get("strength", .7), data.get("direction", 1)
        if (type(strength) not in (float, int) or not 0 <= strength <= 1 or not isfinite(strength)
                or type(direction) is not int or direction not in (-1, 1)):
            raise ValueError("Invalid swing direction or strength.")
        vector = data.get("vector", [direction, 0, 0])
        if (not isinstance(vector, list) or len(vector) != 3
                or any(type(value) not in (int, float) or not -1 <= value <= 1 for value in vector)):
            raise ValueError("Invalid motion vector.")
        length = hypot(*vector) or 1
        vector = [value / length for value in vector]
        if now - self.last_strike[slot].get(command, -10) < .105:
            return "Swing again"
        if command == "gesture" and (not entry["active"] or entry["ceremony"] and now - entry["changed"] < 3.5):
            return "Ignite the blade first"
        if kind == "purify" and entry["config"]["crystal"] != "red":
            raise ValueError("Use a red crystal to begin purification.")
        if self.duel and self.arena and command in ("gesture", "force"):
            resource = "stamina" if command == "gesture" else "energy"
            cost = (.07 if kind == "block" else .10 + .12 * strength) if command == "gesture" else .36
            if not self.arena["playing"]:
                return "Waiting for the duel"
            if self.arena[resource][slot] < cost:
                return "Recovering stamina" if resource == "stamina" else "Recharging Force"
            self.arena[resource][slot] -= cost
        self.last_strike[slot][command] = now
        self.scene = "saber"
        self.events = [event for event in self.events if now - event["time"] < FORCE.get(event["kind"], SEQUENCES.get(event["kind"], TRANSIENTS.get(event["kind"], 1.28)))]
        if command == "sequence":
            self.events = [event for event in self.events if event["kind"] not in SEQUENCES]
        if kind in ("bleed", "purify"):
            entry["config"] = {**entry["config"], "crystal": "red" if kind == "bleed" else "white"}
        config = entry["config"]
        event = dict(kind=kind, slot=slot, time=now, direction=direction, strength=strength, duel=self.duel, vector=vector,
                     crystal=config["crystal"], blade=config["blade"], width=config["settings"]["width"], pommel=config["parts"][4],
                     score=bool(self.arena and self.duel and command == "gesture" and kind != "block"))
        if self.duel and command == "gesture":
            self.clash(event, now)
        self.events.append(event)
        self.events = self.events[-8:]

    def clash(self, strike, now):
        for other in reversed(self.events):
            if (other["kind"] in GESTURES and other["slot"] != strike["slot"] and other["duel"]
                    and not other.get("matched") and now - other["time"] < .58
                    and (strike["kind"], other["kind"]) != ("block", "block")):
                blocker = next((event for event in (strike, other) if event["kind"] == "block"), None)
                left, right = (strike, other) if strike["slot"] == 0 else (other, strike)
                left_speed, right_speed = (1.05 + .65 * event["strength"] for event in (left, right))
                if blocker:
                    impact = (-.27, .27)[blocker["slot"]]
                    delay = .075
                else:
                    left_head = -.37 + (now - left["time"]) * left_speed
                    right_head = .37 - (now - right["time"]) * right_speed
                    delay = max(0, (right_head - left_head) / (left_speed + right_speed))
                    impact = min(.33, max(-.33, left_head + delay * left_speed))
                self.events.append({**strike, "kind": "clash", "impact": impact, "time": now + delay, "score": False})
                self.note("clash")
                strike["matched"] = other["matched"] = True
                break
