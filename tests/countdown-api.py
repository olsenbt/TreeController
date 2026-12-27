"""Exercise timing and authorization without accessing GPIO."""
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
sys.modules.setdefault("frame_output", SimpleNamespace(BLACK=b"", read_frame=None, write_frame=None))
import app
import countdown as c


class CountdownTest(unittest.TestCase):
    def setUp(self):
        self.client = app.app.test_client()
        app.process, app.playback = None, app.OFF
        app.PASSWORD = "test"
        app.PASSWORDS = {"admin": "master", "viewer": "test"}
        self.source = app.runtime_path / "countdown.rgb"
        with self.source.open("wb") as f:
            f.truncate(c.SIZE)
            f.seek(c.frame_index(0) * c.FRAME_BYTES)
            f.write(b"A" * c.FRAME_BYTES)
        source = patch.object(c, "SHOW", self.source)
        source.start()
        self.addCleanup(source.stop)

    def test_rollover_and_rehearsals(self):
        zero = int(datetime(2027, 1, 1, 8, tzinfo=timezone.utc).timestamp())
        for dt in (-7*86400, -10, 0, 89):
            self.assertEqual(c.target_for("live", zero+dt), zero)
        for mode, (lead, step) in c.TESTS.items():
            for now in [zero-1.1, zero, zero+59.95]:
                target = c.target_for(mode, now)
                self.assertEqual(target % step, 0)
                self.assertTrue(lead <= target-now <= lead+step)

    @patch("app.subprocess.Popen")
    def test_rehearsal_only_for_admin(self, popen):
        self.assertEqual(self.client.post("/countdown").status_code,401)
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Bearer test"
        self.assertEqual(self.client.post("/countdown?mode=minute").status_code,403)
        popen.return_value.wait.side_effect = app.subprocess.TimeoutExpired("player", .35)
        popen.return_value.poll.return_value = None
        self.assertEqual(self.client.post("/countdown").json["mode"],"live")
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Bearer master"
        self.assertEqual(self.client.post("/countdown?mode=123").status_code,400)
        app.process = None
        result = self.client.post("/countdown?mode=minute").json
        self.assertEqual(result["target"] % 60, 0)
        self.assertEqual(result["mode"], "minute")
        self.assertEqual(self.client.get("/status?format=json").json["target"],result["target"])
        self.assertIn("nowMs",self.client.get("/countdown").json)
        self.source.write_bytes(b"short")
        self.assertEqual(self.client.post("/countdown").status_code,503)

    def test_window_spans_zero_and_wraps(self):
        for tick in [-5000*c.FPS, -300*c.FPS-1,-1,0,90*c.FPS,114*c.FPS]:
            self.assertIn(c.frame_index(tick),range(c.SIZE//c.FRAME_BYTES))
        self.assertEqual(c.frame_index(114*c.FPS),c.frame_index(90*c.FPS))
        with patch.object(c.time,"time_ns",return_value=99_999_000_000):
            packet=c.window(100, 45)
        self.assertEqual(len(packet),20+round(1.5*c.FPS)*c.FRAME_BYTES)
        self.assertEqual(packet[20:20+c.FRAME_BYTES],bytes(c.FRAME_BYTES))
        self.assertEqual(packet[20+c.FRAME_BYTES:20+c.FRAME_BYTES*2],b"A"*c.FRAME_BYTES)

    def test_absolute_timing_catches_up_after_a_stall(self):
        now = 39 * c.NS
        hits = []
        def advance(seconds):
            nonlocal now
            now += round(seconds*c.NS)
        def send(frame):
            advance(.035)
            if frame[0]: hits.append(now)
            if 65*c.NS < now < 65*c.NS+50_000_000: advance(.48)
        report = app.runtime_path/"test-timing.json"
        c.run(100,send,report,clock=lambda:now,sleep=advance,until=c.FPS+1)
        self.assertEqual(hits,[100*c.NS])
        self.assertEqual(json.loads(report.read_text())["zeroMs"],0)


if __name__ == "__main__":
    unittest.main()
