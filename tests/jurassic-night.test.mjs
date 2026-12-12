import assert from 'node:assert/strict';
import test from 'node:test';
import { calls } from '../js/jurassic-orientation.js';
import { cameraSweep } from '../js/jurassic-night-visuals.js';
import { cameras, customNight, nightShift, standardMinutes } from '../js/jurassic-shifts.js';

const quiet = { night: customNight, custom: {}, seed: 4157, intro: false, debug: true };
const eventsOf = (game, type) => game.drainEvents().filter(event => event.type === type);

function waitFor(game, predicate, seconds = 120) {
  for (let i = 0; i < seconds * 10; i++) {
    if (predicate(game.snapshot())) return;
    game.advance(.1);
  }
  assert.ok(predicate(game.snapshot()), 'Simulation condition was not reached');
}

test('campaign starts with three in transfer, rex in isolation and calls on nights one through four', () => {
  for (let night = 1; night <= customNight; night++) {
    const game = nightShift({ night, seed: 33 });
    const { duration, phase, power, elapsed, camera, animals } = game.snapshot();
    assert.equal(duration, standardMinutes * 60);
    assert.equal(phase, 'survival');
    assert.equal(elapsed, 0);
    assert.equal(power, 100);
    assert.equal(camera, 'pen');
    assert.deepEqual(Object.values(animals).filter(animal => animal.node === 'pen').map(animal => animal.species),
      ['raptor', 'dilophosaurus', 'carnotaurus']);
    assert.equal(animals.rex.node, 'rex');
    assert.deepEqual(eventsOf(game, 'call-start').map(event => calls[event.night - 1].asset),
      night <= 4 ? ['jp_day' + night] : []);
  }
});

test('the opening transfer lineup outlasts the initial tune-in and departs one animal at a time', () => {
  const game = nightShift({ ...quiet, minutes: 4, custom: { raptor: 20, dilophosaurus: 20, carnotaurus: 20, rex: 20 } });
  const inCompound = () => Object.values(game.snapshot().animals).filter(animal => animal.node === 'pen')
    .map(animal => animal.species);
  assert.deepEqual(cameras.slice(0, 2).map(({ id, number }) => [id, number]), [['pen', '01'], ['rex', '02']]);
  game.interact('monitor');
  game.advance(10);
  assert.deepEqual(inCompound(), ['raptor', 'dilophosaurus', 'carnotaurus']);
  waitFor(game, () => inCompound().length === 2, 8);
  assert.deepEqual(inCompound(), ['raptor', 'carnotaurus']);
  assert.equal(game.snapshot().animals.rex.node, 'rex');
  assert.equal(game.snapshot().interference, true);
  game.interact('view', 'visitor');
  waitFor(game, () => inCompound().length === 0, 8);
  assert.equal(game.snapshot().animals.rex.node, 'rex');
  assert.ok(game.interact('view', 'rex'));
  assert.equal(game.snapshot().camera, 'rex');
});

test('camera selection persists and shutters and interlocked lamps draw the expected reserve', () => {
  assert.equal(cameras.length, 11);
  const game = nightShift(quiet);
  assert.equal(game.interact('view', 'maintenance'), false);
  assert.ok(game.interact('shutter', 'west'));
  assert.ok(game.interact('light', 'west', true));
  assert.ok(game.interact('light', 'east', true));
  assert.equal(game.snapshot().exits.west.light, false);
  assert.equal(game.snapshot().exits.east.light, true);
  const rate = Object.values(game.diagnostics().loads).reduce((sum, part) => sum + part);
  game.advance(10);
  assert.ok(Math.abs(game.snapshot().power - (100 - 10 * rate)) < 1e-8);
  assert.ok(game.interact('monitor'));
  assert.equal(game.snapshot().exits.west.light, false);
  assert.equal(game.snapshot().exits.east.light, false);
  assert.equal(game.interact('shutter', 'west'), false);
  assert.equal(game.interact('view', 'maintenance'), false);
  assert.equal(game.interact('monitor'), false);
  game.advance(.3);
  assert.ok(game.interact('view', 'maintenance'));
  assert.equal(game.snapshot().interference, true);
  game.advance(.3);
  assert.equal(game.snapshot().interference, false);
  assert.ok(game.interact('monitor'));
  assert.equal(game.interact('light', 'east', true), false);
  game.advance(.3);
  assert.ok(game.interact('light', 'east', true));
  assert.ok(game.interact('monitor'));
  assert.equal(game.snapshot().camera, 'maintenance');
});

test('custom difficulty is fixed and the seed yields the same rolls across frame sizes', () => {
  const options = { ...quiet, custom: { raptor: 22, dilophosaurus: 8, carnotaurus: -1, rex: 0 } };
  const first = nightShift(options);
  const other = nightShift(options);
  first.advance(32);
  for (let i = 0; i < 1280; i++) other.advance(.025);
  assert.deepEqual(first.diagnostics(), other.diagnostics());
  assert.equal(first.snapshot().animals.raptor.level, 20);
  assert.equal(first.snapshot().animals.dilophosaurus.level, 8);
  assert.equal(first.snapshot().animals.carnotaurus.level, 0);
  assert.equal(first.snapshot().animals.rex.node, 'rex');
});

test('static on a watched camera does not change subsequent movement rolls', () => {
  const config = { ...quiet, custom: { raptor: 20 } };
  const office = nightShift(config);
  const watching = nightShift(config);
  watching.interact('monitor');
  office.advance(.3);
  watching.advance(.3);
  watching.interact('view', 'maintenance');
  office.advance(32);
  watching.advance(32);
  const rolls = game => game.diagnostics().events.filter(event => event.type === 'roll');
  assert.deepEqual(rolls(watching), rolls(office));
});

test('the feeding bay audio follows both the dilophosaurus and the tuned channel', () => {
  const game = nightShift({ ...quiet, custom: { dilophosaurus: 20 } });
  waitFor(game, state => state.animals.dilophosaurus.node === 'maintenance');
  assert.equal(eventsOf(game, 'feeding').length, 0);
  game.interact('monitor');
  game.advance(.3);
  game.interact('view', 'maintenance');
  game.advance(.4);
  assert.equal(eventsOf(game, 'feeding').length, 1);
  game.interact('view', 'visitor');
  game.advance(3.9);
  assert.equal(eventsOf(game, 'feeding').length, 0);
});

test('a stable enclosure picture delays the rex until after the monitor is lowered', () => {
  const game = nightShift({ ...quiet, custom: { rex: 20 } });
  game.interact('monitor');
  game.advance(.3);
  game.interact('view', 'rex');
  game.advance(35);
  assert.equal(eventsOf(game, 'charge').length, 0);
  assert.equal(game.snapshot().animals.rex.pose, .24);
  game.interact('monitor');
  waitFor(game, state => state.chargeProgress !== null, 45);
  assert.deepEqual(game.drainEvents().filter(({ type }) => ['isolation-gate', 'charge'].includes(type))
    .map(({ type }) => type), ['isolation-gate', 'charge']);
  assert.equal(game.snapshot().animals.rex.node, 'tour');
  game.interact('shutter', 'west');
  const west = game.snapshot().doors.west;
  waitFor(game, state => state.animals.rex.node === 'west', 5);
  assert.ok(game.snapshot().chargeProgress > .5);
  game.advance(west.until - game.snapshot().time - .2);
  const before = game.snapshot().power;
  game.advance(.4);
  assert.equal(eventsOf(game, 'strike').length, 1);
  const firstCost = before - game.snapshot().power;
  assert.ok(firstCost > 1.5);
  waitFor(game, state => !state.doors.west, 3);
  waitFor(game, state => state.chargeProgress !== null, 70);
  game.advance(game.snapshot().doors.west.until - game.snapshot().time - .2);
  const second = game.snapshot().power;
  game.advance(.4);
  assert.equal(eventsOf(game, 'strike').length, 1);
  assert.ok(second - game.snapshot().power > firstCost + .7);
});

test('a west breach while viewing CCTV disables the panel until the delayed attack', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20 } });
  waitFor(game, state => Boolean(state.doors.west));
  game.interact('monitor');
  waitFor(game, state => state.doors.west?.breachAt !== undefined, 12);
  assert.equal(game.snapshot().phase, 'survival');
  game.advance(1.4);
  game.interact('monitor');
  game.advance(.3);
  assert.equal(game.snapshot().phase, 'survival');
  game.interact('shutter', 'west');
  game.interact('light', 'west', true);
  assert.equal(eventsOf(game, 'jammed').length, 2);
  assert.deepEqual(game.snapshot().exits.west, { shutter: false, light: false });
  waitFor(game, state => state.phase === 'attack', 1);
  assert.equal(game.snapshot().cause, 'raptor');
  game.advance(3);
  assert.equal(eventsOf(game, 'lost').length, 1);
});

test('a late shutter command cannot block a predator while the shutter is still moving', () => {
  const options = { ...quiet, custom: { raptor: 20 } };
  for (const timing of ['early', 'late']) {
    const game = nightShift(options);
    waitFor(game, state => Boolean(state.doors.west));
    const deadline = game.snapshot().doors.west.until;
    if (timing === 'late') waitFor(game, state => deadline - state.time < .16, 9);
    assert.ok(game.interact('shutter', 'west'));
    assert.equal(game.snapshot().shutterMotion.west.position, 0);
    game.advance(.1);
    assert.ok(game.snapshot().shutterMotion.west.position < 1);
    assert.equal(eventsOf(game, 'strike').length, 0);
    waitFor(game, state => state.phase === 'attack' || state.doors.west?.blockedAt !== null, 1);
    assert.equal(game.snapshot().phase, timing === 'early' ? 'survival' : 'attack');
    assert.equal(eventsOf(game, 'strike').length, timing === 'early' ? 1 : 0);
  }
});

test('a reversing shutter draws power until it opens', () => {
  const game = nightShift(quiet);
  game.interact('shutter', 'east');
  game.advance(.1);
  const position = game.snapshot().shutterMotion.east.position;
  assert.ok(position > 0 && position < 1);
  game.interact('shutter', 'east');
  assert.equal(game.snapshot().shutterMotion.east.position, position);
  assert.ok(game.diagnostics().loads.shutters > 0);
  game.advance(.2);
  assert.equal(game.snapshot().shutterMotion.east.position, 0);
  assert.equal(game.diagnostics().loads.shutters, 0);
});

test('carnotaurus leaves after a quiet inspection', () => {
  const game = nightShift({ ...quiet, custom: { carnotaurus: 20 } });
  waitFor(game, state => state.encounter?.stage === 'investigation');
  waitFor(game, state => !state.encounter, 15);
  assert.equal(game.snapshot().phase, 'survival');
  assert.equal(eventsOf(game, 'recede').length, 1);
});

test('the rare recorded signal plays once, briefly, and only on the power feed', () => {
  const game = nightShift({ ...quiet, seed: 335 });
  game.advance(420);
  assert.equal(eventsOf(game, 'tape-bleed').length, 0);
  game.interact('monitor');
  game.advance(.3);
  game.interact('view', 'visitor');
  game.advance(2);
  assert.equal(eventsOf(game, 'tape-bleed').length, 0);
  game.interact('view', 'power');
  waitFor(game, state => state.tapeBleed, 2);
  assert.equal(eventsOf(game, 'tape-bleed').length, 1);
  game.advance(1.1);
  assert.equal(game.snapshot().tapeBleed, false);
  assert.equal(eventsOf(game, 'tape-bleed').length, 0);
});

test('reserve failure drops the hardware and dawn can interrupt the rex sequence', () => {
  const game = nightShift(quiet);
  const base = game.diagnostics().loads.baseline;
  const duration = game.snapshot().duration;
  game.interact('shutter', 'west');
  game.interact('shutter', 'east');
  const shutterRate = game.diagnostics().loads.shutters;
  game.interact('shutter', 'west');
  game.interact('shutter', 'east');
  const cutoff = duration - 2;
  game.advance((cutoff * (base + shutterRate) - 100) / shutterRate);
  game.interact('shutter', 'west');
  game.interact('shutter', 'east');
  waitFor(game, state => state.phase === 'blackout', duration);
  const dark = game.snapshot();
  assert.equal(dark.outage.species, 'rex');
  assert.equal(dark.outage.stage, 'quiet');
  assert.deepEqual(dark.exits, { west: { shutter: false, light: false }, east: { shutter: false, light: false } });
  game.advance(12);
  assert.equal(eventsOf(game, 'won').length, 1);
  assert.equal(game.snapshot().elapsed, duration);
});

test('a charge that consumes the last of the reserve causes an immediate blackout', () => {
  const game = nightShift({ ...quiet, minutes: 4, seed: 542, custom: { rex: 20 } });
  game.interact('shutter', 'west');
  game.interact('shutter', 'east');
  game.advance(12);
  game.interact('light', 'west', true);
  game.interact('light', 'east', true);
  waitFor(game, state => state.phase === 'blackout', 70);
  const events = game.drainEvents();
  const cut = events.findLast(event => event.type === 'dead-power');
  const strike = events.findLast(event => event.type === 'strike');
  assert.equal(cut.impact, true);
  assert.equal(cut.at, strike.at);
  assert.equal(cut.side, 'west');
  assert.equal(game.snapshot().shutterMotion.west.position, 0);
});

test('calls never delay the clock, controls, reserve or patrols', () => {
  const withCall = nightShift({ night: 1, seed: 33 });
  const silent = nightShift({ night: 1, seed: 33, intro: false });
  assert.equal(eventsOf(withCall, 'call-start').length, 1);
  assert.equal(eventsOf(silent, 'call-start').length, 0);
  for (const game of [withCall, silent]) {
    assert.ok(game.interact('monitor'));
    game.advance(19);
    assert.equal(game.snapshot().phase, 'survival');
    assert.ok(game.snapshot().elapsed >= 19);
    assert.ok(game.snapshot().power < 100);
    game.interact('monitor');
    game.advance(180);
    assert.equal(game.interact('generator'), false);
  }
  assert.deepEqual(withCall.snapshot(), silent.snapshot());
  assert.deepEqual(withCall.drainEvents(), silent.drainEvents());
});

test('CCTV sweeps in both directions, except when fixed or audio only', () => {
  for (const camera of cameras) {
    const views = Array.from({ length: 40 }, (_, second) => cameraSweep(camera, second));
    if (camera.audioOnly) assert.ok(views.every(view => !view.trim));
    else {
      assert.ok(views.some(view => view.position === 0));
      assert.ok(views.some(view => view.position === 1));
    }
    assert.equal(cameraSweep(camera, 7, true).trim, 0);
  }
});

test('the doorway shocks on the first illuminated look per encounter', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20 } });
  game.interact('light', 'west', true);
  waitFor(game, state => state.doors.west?.revealedAt !== undefined);
  const reveal = eventsOf(game, 'reveal');
  assert.equal(reveal.length, 1);
  assert.equal(reveal[0].species, 'raptor');
  assert.equal(reveal[0].side, 'west');
  game.interact('light', 'west', false);
  game.interact('light', 'west', true);
  assert.equal(eventsOf(game, 'reveal').length, 0);
});

test('a free play sandbox can still replay faults and attacks', () => {
  const game = nightShift({ free: true, seed: 33 });
  assert.equal(game.snapshot().phase, 'survival');
  assert.ok(game.trigger('grid'));
  assert.equal(game.snapshot().phase, 'grid');
  game.advance(4);
  assert.equal(game.snapshot().phase, 'survival');
  assert.ok(game.trigger('attack'));
  game.advance(3);
  assert.deepEqual(game.drainEvents().filter(({ type }) => ['impact', 'signal-lost', 'lost'].includes(type))
    .map(({ type }) => type), ['impact', 'signal-lost', 'lost']);
  assert.ok(game.trigger('calm'));
  assert.equal(game.snapshot().attackSignal, 0);
  assert.ok(game.trigger('blackout'));
  assert.equal(game.snapshot().power, 0);
  assert.ok(game.trigger('lockdown'));
  assert.equal(game.snapshot().power, 100);
});

for (const [species, side] of [['raptor', 'west'], ['dilophosaurus', 'east']]) {
  const options = { ...quiet, custom: { [species]: 20 } };
  test(species + ' warns, appears, tests the shutter, then leaves the window', () => {
    const game = nightShift(options);
    waitFor(game, state => Boolean(state.thresholds[side]));
    const door = game.snapshot().doors[side];
    game.interact('light', side, true);
    game.interact('shutter', side);
    game.advance(.4);
    assert.ok(game.snapshot().thresholds[side]);
    assert.ok(door.blockedAt);
    waitFor(game, state => !state.thresholds[side], 7);
    const cues = game.drainEvents().filter(event => event.side === side && event.species === species);
    assert.deepEqual(cues.map(event => event.type), ['approach', 'door', 'reveal', 'strike', 'scratch', 'retreat']);
    assert.ok(cues.at(-1).at - door.blockedAt >= door.hold - .001);
    game.interact('shutter', side);
    game.advance(5);
    assert.equal(game.snapshot().phase, 'survival');
  });
  for (const watching of [false, true]) {
    test(species + ' breaches an open door with monitor ' + (watching ? 'up' : 'down'), () => {
      const game = nightShift(options);
      waitFor(game, state => Boolean(state.thresholds[side]));
      const door = game.snapshot().doors[side];
      if (watching) game.interact('monitor');
      game.advance(door.until - door.arrived - .2);
      assert.equal(game.snapshot().thresholds[side], door);
      game.advance(.4);
      assert.equal(game.snapshot().thresholds[side], null);
      assert.ok(door.breachAt >= door.until);
      assert.equal(game.snapshot().animals[species].state, 'inside');
      waitFor(game, state => state.phase === 'attack', 4);
      const { time, attackSide, cause } = game.snapshot();
      assert.equal(cause, species);
      assert.equal(attackSide, side);
      assert.ok(Math.abs(time - door.breachAt - (watching ? 3.7 : .65)) < .11);
      game.advance(3);
      const sequence = ['office-breath', 'strike-start', 'impact', 'signal-lost', 'lost'];
      assert.deepEqual(game.drainEvents().map(event => event.type).filter(type => sequence.includes(type)), sequence);
    });
  }
  test(species + ' can enter if the shutter is reopened during scratching', () => {
    const game = nightShift(options);
    waitFor(game, state => Boolean(state.thresholds[side]));
    game.interact('shutter', side);
    waitFor(game, state => state.doors[side].scratched, 4);
    game.interact('shutter', side);
    waitFor(game, state => state.phase === 'attack', 8);
    assert.equal(game.snapshot().cause, species);
  });
}

test('a carnotaurus investigation respects the east shutter and the lamp reveals it', () => {
  for (const closed of [false, true]) {
    const game = nightShift({ ...quiet, custom: { carnotaurus: 20 } });
    waitFor(game, state => state.encounter?.stage === 'investigation');
    if (closed) game.interact('shutter', 'east');
    game.interact('light', 'east', true);
    assert.equal(game.snapshot().thresholds.east.species, 'carnotaurus');
    assert.equal(eventsOf(game, 'reveal').length, 1);
    game.advance(6);
    assert.equal(game.snapshot().phase, closed ? 'survival' : 'attack');
    assert.equal(eventsOf(game, 'strike').length, Number(closed));
  }
});

test('an undefended charge reaches the west threshold just before impact', () => {
  const game = nightShift({ ...quiet, custom: { rex: 20 } });
  waitFor(game, state => state.chargeProgress !== null);
  assert.equal(game.snapshot().thresholds.west, null);
  waitFor(game, state => Boolean(state.thresholds.west), 7);
  const door = game.snapshot().thresholds.west;
  assert.ok(door.until - game.snapshot().time <= 1.25);
  game.advance(1.4);
  assert.equal(game.snapshot().phase, 'attack');
  assert.equal(game.snapshot().cause, 'rex');
});

test('campaign patrols activate in stages and become more aggressive over the week', () => {
  const levels = game => Object.values(game.snapshot().animals).map(animal => animal.level);
  const first = nightShift({ night: 1, seed: 33 });
  assert.deepEqual(levels(first), [0, 0, 0, 0]);
  first.advance(91);
  assert.deepEqual(levels(first), [3, 0, 0, 0]);
  first.advance(90);
  assert.deepEqual(levels(first), [4, 2, 0, 0]);
  for (let night = 2; night <= 6; night++) {
    const prior = levels(nightShift({ night: night - 1 }));
    const next = levels(nightShift({ night }));
    assert.ok(next.every((level, index) => level >= prior[index]));
    assert.ok(next.some((level, index) => level > prior[index]));
  }
});

test('the raptor hesitates once when observed, then leaves while the camera stays up', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20 } });
  game.interact('monitor');
  game.advance(20);
  assert.equal(game.snapshot().animals.raptor.node, 'pen');
  game.advance(6);
  assert.equal(game.snapshot().animals.raptor.node, 'visitor');
});

test('empty reserve produces the breaker, footsteps, presence, silence and attack in order', () => {
  const game = nightShift(quiet);
  for (const side of ['west', 'east']) game.interact('shutter', side);
  game.advance(260);
  const cues = ['dead-power', 'footstep', 'footstep', 'outage-presence', 'outage-silence', 'strike-start', 'impact', 'lost'];
  assert.deepEqual(game.drainEvents().map(event => event.type).filter(type => cues.includes(type)), cues);
});
