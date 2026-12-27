import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { adventDate, adventSeason, calendarEffects, countdown } from '../js/advent.js';
import { signals, secrets, watches } from '../js/omni-catalog.js';
import { liveFrames } from '../js/live-frames.js';

const calendar = calendarEffects([], [], 2026);
const manifest = name => JSON.parse(readFileSync(new URL('../tools/' + name + '.json', import.meta.url)));

test('the 2026 calendar stays accessible across New Year', () => {
  assert.equal(calendar.length, 32);
  assert.equal(calendar[2].activity, 'omnitrix');
  assert.equal(calendar[25].activity, 'ultimatrix');
  assert.equal(adventSeason(new Date(2027, 0, 1)), 2026);
  assert.deepEqual(adventDate(2026, 32), new Date(2027, 0, 1));
  assert.equal(countdown(4, new Date(2026, 11, 31, 23, 59, 59))[1], '1 second');
  assert.equal(calendarEffects([], [], 2027).length, 25);
});

test('every watch entry has art and every supplied movie and line is mapped to its own form', () => {
  const times = manifest('transformations'), lines = manifest('voice_lines');
  assert.equal(signals.length, 102);
  assert.equal(new Set(signals.map(item => item.id)).size, signals.length);
  assert.equal(watches.length, 5);
  let last = 0;
  for (const [id, [start, end]] of Object.entries(times)) {
    assert.ok(last < start && start < end && end <= 1149.85, id);
    last = end;
    assert.equal(signals.find(item => item.id === id).film, id);
    if (lines[id]) assert.ok(start <= lines[id][0] && lines[id][0] < lines[id][1] && lines[id][1] <= end);
  }
  const extras = manifest('extra_transformations');
  assert.equal(Object.keys(extras).length, 10);
  for (const clips of Object.values(extras)) {
    for (const [id, intervals] of Object.entries(clips)) {
      for (const [kind, range] of Object.entries(intervals)) {
        const target = kind === 'film' ? times : lines;
        assert.ok(!Object.hasOwn(target, id), id);
        assert.ok(range.length === 2 && range[0] >= 0 && range[0] < range[1], id);
        target[id] = range;
      }
    }
  }
  assert.deepEqual(new Set(signals.map(item => item.film)), new Set(Object.keys(times)));
  assert.deepEqual(new Set(signals.map(item => item.line).filter(Boolean)), new Set(Object.keys(lines)));
  for (const { id, film, line, voice } of signals) {
    assert.ok(existsSync(new URL('../assets/ultimatrix/atlas/' + id + '.png', import.meta.url)), id);
    assert.equal(film, id);
    if (Object.hasOwn(lines, id)) {
      assert.equal(line, id);
      assert.equal(voice, null);
    }
  }
  assert.equal(signals.find(item => item.id === 'omni_naut_shock_rock').line, 'shock_rock');
  assert.match(signals.find(item => item.id === 'gax').link, /wcezzPjZEEE&t=62s$/);
  assert.equal(new Set(signals.map(item => item.link).filter(Boolean)).size, 10);
});

test('watch, secret and encore mixes produce bounded looping LED patterns', () => {
  const mixes = [...signals, ...secrets].map(item => item.effect).concat(calendar.slice(26).map(day => day.bonus || day));
  for (const effect of mixes) {
    if (!effect.recipe) { assert.match(effect.script, /^omnitrix_/); continue; }
    const { seconds } = effect.recipe;
    assert.ok([4, 8, 12].includes(seconds));
    assert.ok(effect.name.length <= 40);
    let peak = 0;
    for (let id = 0; id < 300; id++) {
      const point = { id, height: id / 300, azimuth: (id * .73) % (2 * Math.PI) - Math.PI };
      const t = (id * .037 + .013) % seconds;
      const rgb = effect.rgb(point, t);
      assert.deepEqual(rgb, effect.rgb(point, t + seconds), effect.name);
      assert.ok(rgb.every(c => Number.isInteger(c) && c >= 0 && c <= 255), effect.name);
      peak = Math.max(peak, ...rgb);
    }
    assert.ok(peak > 70, effect.name);
  }
});

test('live windows interpolate in phase, preserve source changes and stop at the last frame', () => {
  const frame = Buffer.alloc(29);
  frame.write('RGB1');
  frame.writeUInt32BE(22, 4);
  frame.writeUInt32BE(432, 8);
  frame.writeDoubleBE(9.5, 12);
  frame.set([10, 0, 0, 30, 0, 0, 70, 0, 0], 20);
  const stream = liveFrames(frame, 3, undefined, 90, 110);
  assert.equal(stream.sample(100)[0], 20);
  assert.equal(stream.sample(100 + 1000 / 22)[0], 50);
  assert.equal(stream.sample(9000)[0], 70);
  frame.writeUInt32BE(433, 8);
  assert.equal(liveFrames(frame, 3, stream, 180, 220).sample(200)[0], 20);
  assert.equal(liveFrames(frame.subarray(1), 3, stream, 80, 100), undefined);
  const raw = liveFrames(Uint8Array.of(100, 5, 0), 3, stream, 140, 200);
  assert.deepEqual([...raw.sample(200)], [100, 5, 0]);
  const next = liveFrames(Uint8Array.of(0, 5, 200), 3, raw, 280, 300);
  assert.deepEqual([...next.sample(350)], [50, 5, 100]);
});
