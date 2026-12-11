import assert from 'node:assert/strict';
import test from 'node:test';
import { cameras, customNight, nightShift, nights, standardMinutes } from '../js/jurassic-shifts.js';

const quiet = { night: customNight, custom: {}, seed: 4157, intro: false, debug: true };
const eventsOf = (game, type) => game.drainEvents().filter(event => event.type === type);

function waitFor(game, predicate, seconds = 120) {
  for (let i = 0; i < seconds * 10; i++) {
    if (predicate(game.snapshot())) return;
    game.advance(.1);
  }
  assert.ok(predicate(game.snapshot()), 'Simulation condition was not reached');
}

test('campaign starts with four animals at the compound and only the five recorded nights ring', () => {
  for (let night = 1; night <= customNight; night++) {
    const game = nightShift({ night, seed: 33 });
    const { duration, phase, power, elapsed, camera, animals } = game.snapshot();
    assert.equal(duration, standardMinutes * 60);
    assert.equal(phase, night === 1 ? 'normal' : 'survival');
    assert.equal(elapsed, 0);
    assert.equal(power, 100);
    assert.equal(camera, 'pen');
    assert.deepEqual(Object.values(animals).filter(animal => animal.node === 'pen').map(animal => animal.species),
      ['raptor', 'dilophosaurus', 'carnotaurus', 'rex']);
    assert.equal(eventsOf(game, 'call-start').length, Number(night < nights.length));
  }
});

test('the opening transfer lineup outlasts the initial tune-in and departs one animal at a time', () => {
  const game = nightShift({ ...quiet, minutes: 4, custom: { raptor: 20, dilophosaurus: 20, carnotaurus: 20, rex: 20 } });
  const inCompound = () => Object.values(game.snapshot().animals).filter(animal => animal.node === 'pen')
    .map(animal => animal.species);
  assert.deepEqual(cameras.slice(0, 2).map(({ id, number }) => [id, number]), [['pen', '01'], ['rex', '02']]);
  game.interact('monitor');
  game.advance(10);
  assert.deepEqual(inCompound(), ['raptor', 'dilophosaurus', 'carnotaurus', 'rex']);
  waitFor(game, () => inCompound().length === 3, 8);
  assert.deepEqual(inCompound(), ['raptor', 'dilophosaurus', 'carnotaurus']);
  assert.equal(game.snapshot().animals.rex.node, 'rex');
  assert.equal(game.snapshot().interference, true);
  waitFor(game, () => inCompound().length === 0, 8);
  assert.equal(game.snapshot().animals.rex.node, 'rex');
  assert.ok(game.interact('view', 'rex'));
  assert.equal(game.snapshot().camera, 'rex');
});

test('camera selection persists and shutters and separate lamps draw the expected reserve', () => {
  assert.equal(cameras.length, 11);
  const game = nightShift(quiet);
  assert.equal(game.interact('view', 'maintenance'), false);
  assert.ok(game.interact('shutter', 'west'));
  assert.ok(game.interact('light', 'west', true));
  assert.ok(game.interact('light', 'east', true));
  assert.equal(game.snapshot().exits.west.light, true);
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
  assert.equal(first.snapshot().animals.rex.node, 'pen');
});

test('static on a watched camera does not change subsequent movement rolls', () => {
  const config = { ...quiet, custom: { raptor: 20 } };
  const office = nightShift(config);
  const watching = nightShift(config);
  watching.interact('monitor');
  office.advance(.3);
  watching.advance(.3);
  watching.interact('view', 'visitor');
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
  game.interact('monitor');
  game.advance(.3);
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
  game.advance(51);
  game.interact('light', 'west', true);
  game.interact('light', 'east', true);
  waitFor(game, state => state.phase === 'blackout', 40);
  const events = game.drainEvents();
  const cut = events.findLast(event => event.type === 'dead-power');
  const strike = events.findLast(event => event.type === 'strike');
  assert.equal(cut.impact, true);
  assert.equal(cut.at, strike.at);
  assert.equal(cut.side, 'west');
  assert.equal(game.snapshot().shutterMotion.west.position, 0);
});

test('the orientation call runs before survival, followed by the quiet interval and one generator startup', () => {
  const game = nightShift({ night: 1, seed: 33, orientationWait: 266, debug: true });
  assert.equal(eventsOf(game, 'call-start').length, 1);
  game.advance(250);
  assert.equal(game.snapshot().opening, 'call');
  assert.ok(Object.values(game.snapshot().animals).every(animal => animal.node === 'pen'));
  assert.equal(game.snapshot().elapsed, 0);
  assert.ok(game.interact('call-finished'));
  game.advance(11.8);
  assert.equal(game.snapshot().opening, 'quiet');
  game.advance(.4);
  assert.equal(game.snapshot().phase, 'grid');
  assert.equal(game.snapshot().opening, 'dark');
  assert.equal(game.interact('generator'), false);
  game.advance(5);
  assert.equal(game.snapshot().opening, 'standby');
  assert.equal(eventsOf(game, 'generator-standby').length, 1);
  game.advance(10);
  assert.equal(game.snapshot().opening, 'standby');
  assert.ok(game.interact('generator'));
  assert.equal(game.interact('generator'), false);
  game.advance(2.6);
  assert.equal(game.snapshot().phase, 'survival');
  assert.equal(game.snapshot().elapsed, 0);
  assert.equal(game.snapshot().power, 100);
  assert.equal(game.interact('generator'), false);
  assert.equal(nightShift({ night: 1, intro: false }).snapshot().phase, 'survival');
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
  assert.equal(game.snapshot().phase, 'normal');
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
