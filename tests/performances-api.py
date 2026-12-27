"""Exercise show playback without GPIO or a stored production show."""
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
sys.modules.setdefault("frame_output", SimpleNamespace(BLACK=b"", read_frame=None, write_frame=None))
import app
import frame_clips as clips


class PerformanceTests(unittest.TestCase):
    def setUp(self):
        self.client = app.app.test_client()
        app.PASSWORD = "test"
        app.PASSWORDS = {"viewer": "test"}
        app.process, app.playback = None, app.OFF
        self.path = app.runtime_path / "performances.rgb"
        self.key = bytes(32)
        self.fps = round(1 / clips.FRAME_TIME)
        clips.write_clip(self.path, self.key, (bytes([n])*clips.FRAME_BYTES for n in range(180)))
        self.path.with_suffix(".rgb.json").write_text(json.dumps(dict(
            pixels=app.PIXEL_COUNT, fps=self.fps, key=self.key.hex(), tracks={"starfall": [20, 120, 60]})))

    def test_window_never_leaks_the_next_show(self):
        marker = app.runtime_path / "marker.json"
        for repeat in (60, 0):
            marker.write_text(json.dumps([111, str(self.path), 1, 120, 20, repeat]))
            with patch.object(clips.time, "monotonic", return_value=1 + 119.25/self.fps):
                window = clips.preview_window(marker, 111)
            expected = [139, *range(20+repeat, 20+repeat+round(1.5*self.fps)-1)]
            self.assertEqual(window[20::clips.FRAME_BYTES], bytes(expected))

    @patch("app.start_effect")
    def test_seek_and_validation(self, start):
        path = "/run_script?script=starfall"
        self.assertEqual(self.client.get(path).status_code, 401)
        self.client.environ_base["HTTP_AUTHORIZATION"] = "Bearer test"
        with patch.object(app, "ROOT", self.path.parent):
            for invalid in ("-1", "hello", "99"):
                self.assertGreaterEqual(self.client.get(path+"&start="+invalid).status_code, 400)
            start.assert_not_called()
            start.return_value = ("OK", 200)
            self.assertEqual(self.client.get(path+"&start=2").status_code, 200)
            self.assertEqual(start.call_args.args[2][-4:], ("20", "120", "60", str(2*self.fps)))
            self.path.write_bytes(b"partial")
            self.assertEqual(self.client.get(path).status_code, 503)
            start.assert_called_once()


if __name__ == "__main__":
    unittest.main()
