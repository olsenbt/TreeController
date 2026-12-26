import assert from 'node:assert/strict';
import test from 'node:test';
import { patterns, layers, studioEffect, bakeStudio, validRecipe } from '../js/studio-patterns.js';

const recipe = { name: 'Candy Circuit', pattern: 'circuit', seconds: 8,
  layer: 'none', strength: 80, colors: ['ff0000', 'ffffff', '00ff00'] };
const model = count => Array.from({ length: count }, (_, id) => ({
  id, height: id / (count - 1), azimuth: (id * .73) % (Math.PI * 2) - Math.PI,
}));

test('all patterns and layers loop without a jump and stay within RGB range', () => {
  for (const pattern of Object.keys(patterns)) {
    for (const layer of Object.keys(layers)) {
      const effect = studioEffect({ ...recipe, pattern, layer });
      const colors = new Set();
      for (const point of model(120)) {
        const rgb = effect.rgb(point, .45);
        assert.deepEqual(effect.rgb(point, 8.45), rgb);
        assert.ok(rgb.every(value => Number.isInteger(value) && value >= 0 && value <= 255));
        for (const seconds of [.45, 1, 2.75, 4.9]) colors.add(effect.rgb(point, seconds).join(','));
      }
      assert.ok(colors.size > 5, pattern);
    }
  }
});

test('Circuit Pulse uses both chosen colors and the overlay respects strength', () => {
  const effect = studioEffect(recipe);
  const zero = studioEffect({ ...recipe, layer: 'snow', strength: 0 });
  const full = studioEffect({ ...recipe, layer: 'snow', strength: 100 });
  const points = model(1000);
  assert.ok(points.some(p => effect.rgb(p, 1)[0] > 90 && !effect.rgb(p, 1)[1]));
  assert.ok(points.some(p => effect.rgb(p, 1)[1] > 200));
  assert.ok(points.some(p => full.rgb(p, 1)[1] > effect.rgb(p, 1)[1]));
  for (const p of points) assert.deepEqual(zero.rgb(p, 1), effect.rgb(p, 1));
});

test('physical strand order, duration, preview scaling and frame rates', () => {
  for (const [size, fps] of [[1000, 22], [200, 30]]) {
    const points = model(size);
    const effect = studioEffect({ ...recipe, layer: 'twinkle' });
    const clip = bakeStudio(effect, points);
    assert.equal(clip.length, size * 3 * 8 * fps);
    for (const frame of [0, 1, 8 * fps - 1]) {
      for (const p of points) {
        const offset = (frame * size + p.id) * 3;
        const expected = [...clip.slice(offset, offset + 3)].map(c => Math.floor(c * .28));
        assert.deepEqual(effect.preview(p, frame / fps), expected);
      }
    }
  }
});

test('bad saved data cannot select a renderer or unbounded duration', () => {
  assert.ok(validRecipe(recipe));
  for (const invalid of [{ pattern: '__proto__' }, { layer: 'toString' }, { seconds: 600 },
    { name: '' }, { colors: ['ff0000'] }, { strength: -1 }]) {
    assert.ok(!validRecipe({ ...recipe, ...invalid }));
  }
});
