"""Exercise the authenticated API without a Pi, LED driver or real effect process."""

import json
import struct
import sys
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
sys.modules.setdefault("frame_output", SimpleNamespace(BLACK=b"", read_frame=None, write_frame=None))
import app
import frame_clips


class StudioTest(unittest.TestCase):
    def setUp(self):
        self.client = app.app.test_client()
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Bearer test"
        self.data = bytes([255, 128, 0]) * (app.PIXEL_COUNT * round(4 / app.FRAME_TIME))
        app.PASSWORDS = {"viewer": "test"}
        app.PASSWORD = "test"
        app.process = app.studio_clip = None
        app.playback = app.OFF

    def upload(self, data, label="Pulse"):
        return self.client.post("/studio", query_string={"label": label}, data=data,
                                content_type="application/octet-stream")

    def test_invalid_requests_leave_playback_alone(self):
        self.assertEqual(self.client.post("/studio", json={}).status_code, 415)
        self.assertEqual(self.upload(self.data[:-1]).status_code, 413)
        self.assertEqual(self.upload(self.data * 4).status_code, 413)
        for label in [" ", "a" * 41, "x\ny"]:
            self.assertEqual(self.upload(self.data, label).status_code, 400)
        self.client.environ_base.pop("HTTP_AUTHORIZATION")
        self.assertEqual(self.upload(self.data).status_code, 401)
        self.assertEqual(app.playback, app.OFF)
        self.assertIsNone(app.studio_clip)

    @patch("app.read_frame", return_value=b"raw")
    def test_live_window_wrap_and_raw_fallback(self, read):
        path = app.runtime_path / "test.rgb"
        count = 64
        frame_clips.write_clip(path, bytes(32), (bytes([n]) * frame_clips.FRAME_BYTES for n in range(count)))
        app.preview_marker.write_text(json.dumps([100, str(path), 50, count]))
        app.process = SimpleNamespace(pid=100, poll=lambda: None)
        with patch("frame_clips.time.monotonic", return_value=50 + 63.5 * app.FRAME_TIME):
            packet = self.client.get("/frame?window=1").data
        magic, fps, pid, position = struct.unpack(">4sIId", packet[:20])
        self.assertEqual((magic, fps, pid), (b"RGB1", round(1 / app.FRAME_TIME), 100))
        self.assertAlmostEqual(position, 63.5)
        self.assertEqual(packet[20::frame_clips.FRAME_BYTES], bytes([63, *range(round(1.5 * fps) - 1)]))
        self.assertEqual(self.client.get("/frame").data, b"raw")
        app.process.pid = 101
        self.assertEqual(self.client.get("/frame?window=1").data, b"raw")
        self.client.environ_base.pop("HTTP_AUTHORIZATION")
        self.assertEqual(self.client.get("/frame?window=1").status_code, 401)

    @patch("app.subprocess.Popen")
    def test_play_resume_replace(self, popen):
        popen.return_value.wait.side_effect = app.subprocess.TimeoutExpired("player", .35)
        popen.return_value.poll.return_value = None
        response = self.upload(self.data)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json["label"], "Pulse")
        self.assertEqual(response.json["script"], "studio")
        args = popen.call_args.args[0]
        self.assertEqual(Path(args[-3]).name, "frame_clips.py")
        source, count = frame_clips.open_clip(Path(args[-2]), bytes.fromhex(args[-1]))
        with source:
            self.assertEqual(count, round(4 / app.FRAME_TIME))
            self.assertEqual(source.read(3), bytes([71, 35, 0]))
        replay = "/run_script?script=studio&effect=" + response.json["effect"]
        app.process = None
        self.assertEqual(self.client.get(replay).status_code, 200)
        app.process = None
        self.assertEqual(self.upload(self.data[::-1], "New").status_code, 200)
        self.assertEqual(self.client.get(replay).status_code, 404)
        self.assertEqual(self.client.get("/status?format=json").json["label"], "New")


if __name__ == "__main__":
    unittest.main()
