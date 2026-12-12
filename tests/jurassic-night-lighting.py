import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))

from jurassic_effect import effect_for
from jurassic_session import Park


class NightLightingTest(unittest.TestCase):
    def setUp(self):
        self.park = Park(None, now=0)
        self.pixel = (-.8, .4, 0., 0., 0., .5, 'lighting')
        self.message = dict(key='survival', power=100, intensity=0, monitor=False,
                            west=False, east=False, reduced=False)

    def render(self, **updates):
        self.park.night_signal(dict(self.message, **updates), 4.2)
        return effect_for(self.park.state, self.pixel, 4.2, 4.2)

    def test_brightness_and_legacy_payload(self):
        full = self.render()
        self.assertTrue(any(full))
        self.assertEqual(self.render(brightness=.25), [channel * .25 for channel in full])
        self.assertEqual(self.render(brightness=0), [0., 0., 0.])
        with self.assertRaises(ValueError):
            self.render(brightness=1.5)

    def test_blackout_tracks_only_footsteps(self):
        self.assertEqual(self.render(key='blackout'), [0., 0., 0.])
        self.assertTrue(any(self.render(key='blackout', overlay='footstep', intensity=.6, serial=1, effectAge=.11)))
        self.assertEqual(self.render(key='blackout', overlay='footstep', accent='impact', intensity=1), [0., 0., 0.])

    def test_presence_tracks_eye_glints_then_returns_to_dark(self):
        self.pixel = (-.8, .52, 0., -1.25, 0., .5, 'lighting')
        dim = self.render(key='blackout', presence=True)
        bright = effect_for(self.park.state, self.pixel, 5.2, 5.2)
        self.assertGreater(sum(bright), sum(dim))
        self.assertEqual(self.render(key='blackout', presence=False), [0., 0., 0.])
        with self.assertRaises(ValueError):
            self.render(presence=1)

    def test_danger_mix_is_bounded_and_reduced(self):
        baseline = sum(self.render())
        strong = sum(self.render(danger=1))
        reduced = sum(self.render(danger=1, reduced=True))
        self.assertGreater(strong, reduced)
        self.assertGreater(reduced, baseline)
        with self.assertRaises(ValueError):
            self.render(danger=2)

    def test_impact_is_directional_and_reduced(self):
        baseline = self.render()
        self.assertEqual(self.render(overlay='footstep', accent='impact', side='east', intensity=.8), baseline)
        strong = self.render(overlay='footstep', accent='impact', side='west', intensity=.8)
        reduced = self.render(overlay='footstep', accent='impact', side='west', intensity=.8, reduced=True)
        self.assertGreater(sum(strong), sum(reduced))
        self.assertGreater(sum(reduced), sum(baseline))

    def test_charge_pulses_scale_with_the_audio_playback_rate(self):
        baseline = self.render()
        settings = dict(overlay='charge', side='west', intensity=.8)
        normal = self.render(**settings, serial=1, effectAge=2.12)
        longer = self.render(**settings, serial=2, effectAge=2.12*6.5/5.05, chargeDuration=6.5)
        self.assertGreater(sum(normal), sum(baseline))
        for a, b in zip(normal, longer):
            self.assertAlmostEqual(a, b)


if __name__ == '__main__':
    unittest.main()
