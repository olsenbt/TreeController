import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { calendarEffects } from '../js/advent.js';
import { fighters, roster, byLabel, randomFighter } from '../js/smash-fighters.js';
import { bakeStudio } from '../js/studio-patterns.js';

const asset = name => readFileSync(new URL('../assets/smash/' + name, import.meta.url));

test('December 30 opens the picker and keeps the former gift', () => {
  const days = calendarEffects([], [], 2026);
  assert.equal(days[29].activity, 'smash');
  assert.equal(days[29].bonus.name, 'Champagne Fizz');
  assert.equal(days[30].name, 'Midnight Chimes');
  assert.ok(!calendarEffects([], [], 2025).some(day => day.activity === 'smash'));
});

test('the six full rows, DLC row and alternates match the recording', () => {
  assert.equal(roster.length, 86);
  assert.deepEqual(roster.slice(78).map(group => group[0].name), [
    'Steve','Sephiroth','Pyra','Kazuya','Sora','Mii Brawler','Mii Swordfighter','Mii Gunner',
  ]);
  assert.equal(fighters.length, 101);
  assert.equal(byLabel.size, fighters.length);
  assert.equal(asset('select.webp').toString('ascii', 8, 12), 'WEBP');
  assert.ok(asset('menu.mp3').length > 1e6);
  const clips = new Set(fighters.map(f => f.clip));
  assert.equal(clips.size, 98);
  for (const clip of clips) {
    assert.equal(asset(clip + '.webp').toString('ascii', 8, 12), 'WEBP');
    assert.ok(asset(clip + '.mp3').length > 10000);
  }
  for (const f of fighters) {
    const values = [(f.tile + .5)/roster.length, (f.index + .5)/roster[f.tile].length];
    assert.equal(randomFighter(() => values.shift()), f);
    assert.equal(byLabel.get(f.effect.name), f);
  }
});

const model = count => Array.from({ length: count }, (_, id) => ({
  id, height: id / count, azimuth: (id * .75) % (Math.PI*2) - Math.PI,
}));

test('each fighter produces distinct animated RGB data and matching eight-second previews', () => {
  const patterns = new Set();
  for (const { name, effect } of fighters) {
    const points = model(100);
    const loop = bakeStudio(effect, points);
    assert.equal(loop.length, 8 * 30 * 300);
    assert.ok(effect.name.length <= 40);
    assert.ok(loop.some(c => c >= 128), name);
    assert.notDeepEqual(loop.subarray(0,300), loop.subarray(900,1200), name);
    patterns.add(loop.subarray(0,1200).join(','));
    for (const p of points) {
      const t = p.id / 30;
      const rgb = effect.rgb(p, t);
      const offset = 3 * (points.length * p.id + p.id);
      assert.deepEqual([...loop.subarray(offset, offset+3)], rgb, name);
      assert.deepEqual(effect.preview(p,t), rgb.map(v => Math.floor(v*.28)), name);
      assert.deepEqual(effect.rgb(p,t+8), rgb, name);
    }
  }
  assert.equal(patterns.size, fighters.length);
  assert.equal(bakeStudio(fighters[0].effect, model(1000)).length, 528000);
});
