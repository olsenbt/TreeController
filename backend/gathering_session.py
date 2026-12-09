"""Keep both workshop stations and their shared animation in one tree process."""

import json
from math import isfinite
import re
from time import monotonic
from uuid import uuid4

from gathering_effect import BLADES, CRYSTALS, DEFAULT, FORCE, GESTURES, SEQUENCES, player

LEASE_SECONDS = 12


def read_config(config):
    if not isinstance(config, dict):
        raise ValueError("Choose a saber configuration.")
    crystal, secondary, blade, parts = (config.get(key) for key in ("crystal", "secondary", "blade", "parts"))
    if (not isinstance(crystal, str) or crystal not in CRYSTALS
            or not isinstance(secondary, str) or secondary not in CRYSTALS
            or blade not in BLADES or not isinstance(parts, list) or len(parts) != 5
            or any(type(value) is not int or not 0 <= value <= 3 for value in parts)):
        raise ValueError("Invalid saber components.")
    return dict(crystal=crystal, secondary=secondary, blade=blade, parts=parts)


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
        self.last_strike = [-10., -10.]

    def write(self):
        temporary = self.path.with_suffix(".tmp")
        state = dict(players=self.players, events=self.events, duel=self.duel, display_slot=self.display_slot)
        temporary.write_text(json.dumps(state), encoding="utf-8")
        temporary.replace(self.path)

    def snapshot(self, now):
        return dict(epoch=self.epoch, duel=self.duel, active=[entry["active"] for entry in self.players],
                    occupied=[bool(station and station[1] > now) for station in self.stations])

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
        if command == "join":
            config = read_config(data.get("config"))
            if station and station[1] > now and station[0] != token:
                raise StationUnavailable("That station is in use. Try the other station.")
            other = self.stations[1 - slot]
            if other and other[0] == token:
                self.stations[1 - slot] = None
            if slot == 1:
                self.duel = True
            elif not self.duel:
                self.display_slot = slot
            self.players[slot]["config"] = config
        elif data.get("epoch") != self.epoch or not station or station[0] != token or station[1] <= now:
            raise StationUnavailable("This station was disconnected. Join the workshop again.")
        elif command == "leave":
            self.stations[slot] = None
            self.players[slot]["upright"] = 0
            self.write()
            return self.snapshot(now)
        elif command != "sync":
            self.apply(slot, command, data, now)
        self.stations[slot] = (token, now + LEASE_SECONDS)
        if command != "sync":
            self.write()
        return self.snapshot(now)

    def apply(self, slot, command, data, now):
        entry = self.players[slot]
        if command == "config":
            entry["config"] = read_config(data.get("config"))
        elif command in ("ignite", "retract", "display"):
            active = command != "retract"
            if entry["active"] != active:
                entry.update(active=active, changed=now, upright=0)
            if command == "display":
                self.display_slot = slot
                self.duel = False
                self.events.clear()
        elif command == "duel":
            self.duel = True
            self.events.clear()
        elif command == "upright":
            entry["upright"] = now + 1.8 if entry["active"] else 0
        elif command in ("gesture", "force", "sequence"):
            self.trigger(slot, command, data, now)
        else:
            raise ValueError("Unknown workshop action.")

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
        if now - self.last_strike[slot] < .19 or (command == "gesture" and not entry["active"]):
            return
        if kind == "purify" and entry["config"]["crystal"] != "red":
            raise ValueError("Use a red crystal to begin purification.")
        self.last_strike[slot] = now
        self.events = [event for event in self.events if now - event["time"] < FORCE.get(event["kind"], SEQUENCES.get(event["kind"], 1.28))]
        if command == "sequence":
            self.events = [event for event in self.events if event["kind"] not in SEQUENCES]
        if kind in ("bleed", "purify"):
            entry["config"] = {**entry["config"], "crystal": "red" if kind == "bleed" else "white"}
        event = dict(kind=kind, slot=slot, time=now, direction=direction, strength=strength, duel=self.duel,
                     crystal=entry["config"]["crystal"])
        if self.duel and command == "gesture":
            self.clash(event, now)
        self.events.append(event)
        self.events = self.events[-8:]

    def clash(self, strike, now):
        for other in reversed(self.events):
            if (other["slot"] != strike["slot"] and other["kind"] in GESTURES and other["duel"]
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
                self.events.append({**strike, "kind": "clash", "impact": impact, "time": now + delay})
                strike["matched"] = other["matched"] = True
                break
