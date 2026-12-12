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

test('independent patrol clocks start immediately, with the stalker waiting for the pair', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20, dilophosaurus: 20, carnotaurus: 20, rex: 20 } });
  assert.deepEqual(cameras.slice(0, 2).map(({ id, number }) => [id, number]), [['pen', '01'], ['rex', '02']]);
  game.advance(4.96);
  assert.equal(game.snapshot().animals.carnotaurus.node, 'pen');
  game.advance(.01);
  assert.equal(game.snapshot().animals.raptor.node, 'visitor');
  assert.equal(game.snapshot().animals.dilophosaurus.node, 'pen');
  game.advance(.01);
  assert.equal(game.snapshot().animals.dilophosaurus.node, 'visitor');
  game.advance(1.06);
  assert.equal(game.snapshot().animals.carnotaurus.node, 'carno');
  assert.equal(game.snapshot().rexStage, 1);
  const rolls = game.diagnostics().events.filter(event => event.type === 'roll');
  assert.deepEqual(rolls.map(event => event.at), [3.02, 4.97, 4.98, 5.01, 6.04]);
});

test('camera selection persists and shutters and interlocked lamps draw the expected reserve', () => {
  assert.equal(cameras.length, 11);
  const game = nightShift(quiet);
  assert.equal(game.interact('view', 'maintenance'), false);
  assert.ok(game.interact('shutter', 'west'));
  game.advance(.16);
  assert.equal(game.interact('light', 'west', true), false);
  game.advance(.01);
  assert.ok(game.interact('light', 'west', true));
  game.advance(.17);
  assert.ok(game.interact('light', 'east', true));
  assert.equal(game.snapshot().exits.west.light, false);
  assert.equal(game.snapshot().exits.east.light, true);
  const rate = Object.values(game.diagnostics().loads).reduce((sum, part) => sum + part);
  const before = game.snapshot().power;
  game.advance(10);
  assert.ok(Math.abs(game.snapshot().power - (before - 10 * rate)) < 1e-8);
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
  assert.equal(eventsOf(game, 'feeding')[0].close, false);
  game.interact('monitor');
  game.advance(.3);
  game.interact('view', 'maintenance');
  game.advance(.5);
  assert.equal(eventsOf(game, 'feeding')[0].close, true);
  waitFor(game, state => state.animals.dilophosaurus.node !== 'maintenance');
  assert.equal(eventsOf(game, 'feeding-end').length, 1);
  game.advance(2);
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
  waitFor(game, state => state.chargeProgress !== null, 70);
  assert.deepEqual(game.drainEvents().filter(({ type }) => ['isolation-gate', 'charge'].includes(type))
    .map(({ type }) => type), ['isolation-gate', 'charge']);
  assert.equal(game.snapshot().animals.rex.node, 'tour');
  game.interact('shutter', 'west');
  const west = game.snapshot().charge;
  waitFor(game, state => state.animals.rex.node === 'west', 5);
  assert.ok(game.snapshot().chargeProgress > .5);
  game.advance(west.until - game.snapshot().time - .2);
  const before = game.snapshot().power;
  game.advance(.4);
  assert.equal(eventsOf(game, 'strike').length, 1);
  const firstCost = before - game.snapshot().power;
  assert.ok(firstCost > 1 && firstCost < 1.3);
  assert.equal(game.snapshot().charge, null);
  assert.equal(game.snapshot().animals.rex.node, 'rex');
  waitFor(game, state => state.chargeProgress !== null, 70);
  game.advance(game.snapshot().charge.until - game.snapshot().time - .2);
  const second = game.snapshot().power;
  game.advance(.4);
  assert.equal(eventsOf(game, 'strike').length, 1);
  assert.ok(Math.abs(second - game.snapshot().power - firstCost - 5) < .02);
});

test('a breach on CCTV hits on the frame the monitor clears the office', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20 } });
  waitFor(game, state => Boolean(state.doors.west));
  game.interact('monitor');
  waitFor(game, state => state.doors.west?.breachAt !== undefined, 12);
  assert.equal(game.snapshot().phase, 'survival');
  game.advance(1.4);
  game.interact('monitor');
  game.advance(.22);
  assert.ok(game.snapshot().monitorMoving);
  assert.equal(game.snapshot().phase, 'survival');
  game.advance(.01);
  assert.equal(game.snapshot().phase, 'attack');
  assert.equal(game.snapshot().attackSignal, 1);
  assert.equal(game.interact('shutter', 'west'), false);
  const impact = eventsOf(game, 'impact');
  assert.equal(impact.length, 1);
  assert.equal(impact[0].at, game.snapshot().time);
  assert.equal(game.snapshot().cause, 'raptor');
  game.advance(3);
  assert.equal(eventsOf(game, 'lost').length, 1);
});

test('a committed doorway roll waits for a moving shutter in either direction', () => {
  for (const closing of [true, false]) {
    const game = nightShift({ ...quiet, custom: { raptor: 20 } });
    waitFor(game, state => Boolean(state.doors.west));
    if (!closing) game.interact('shutter', 'west');
    game.advance(game.snapshot().animals.raptor.next - game.snapshot().time - .12);
    assert.ok(game.interact('shutter', 'west'));
    game.advance(.23);
    assert.equal(game.snapshot().animals.raptor.node, 'west-door');
    assert.ok(game.snapshot().doors.west.waiting);
    game.advance(.01);
    assert.equal(game.snapshot().animals.raptor.node, closing ? 'visitor' : 'office');
    assert.equal(game.snapshot().exits.west.shutter, closing);
  }
});

test('a reversing shutter draws power until it opens', () => {
  const game = nightShift(quiet);
  game.interact('shutter', 'east');
  game.advance(.18);
  const position = game.snapshot().shutterMotion.east.position;
  assert.ok(position > 0 && position < 1);
  game.interact('shutter', 'east');
  assert.equal(game.snapshot().shutterMotion.east.position, position);
  assert.ok(game.diagnostics().loads.shutters > 0);
  game.advance(.2);
  assert.equal(game.snapshot().shutterMotion.east.position, 0);
  assert.equal(game.diagnostics().loads.shutters, 0);
});

test('the stalker can be held on its feed and waits at the checkpoint when the monitor is down', () => {
  const game = nightShift({ ...quiet, custom: { carnotaurus: 20 } });
  game.interact('monitor');
  game.advance(15);
  assert.equal(game.snapshot().animals.carnotaurus.node, 'pen');
  game.interact('monitor');
  game.advance(30);
  assert.equal(game.snapshot().animals.carnotaurus.node, 'east');
  assert.equal(eventsOf(game, 'stalk').length, 4);
  game.interact('light', 'east', true);
  assert.equal(game.snapshot().thresholds.east, null);
  assert.equal(eventsOf(game, 'reveal').length, 0);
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
  const single = game.diagnostics().loads.shutters;
  game.advance(.18);
  game.interact('shutter', 'east');
  // Hold both shutters until two seconds before dawn, saving reserve for a brief outage.
  const cutoff = duration - 2;
  const saved = ((base + 2 * single) * cutoff - 100) / (2 * single);
  game.advance(1);
  game.interact('shutter', 'west');
  game.advance(.18);
  game.interact('shutter', 'east');
  game.advance(saved - .03);
  game.interact('shutter', 'west');
  game.advance(.18);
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
  const game = nightShift({ ...quiet, minutes: 6, seed: 542, custom: { rex: 20 } });
  game.interact('shutter', 'west');
  waitFor(game, state => state.phase === 'blackout', 170);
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
  waitFor(game, state => Boolean(state.thresholds.west));
  assert.equal(game.snapshot().exits.west.light, false);
  assert.equal(eventsOf(game, 'reveal').length, 0);
  game.interact('light', 'west', true);
  const reveal = eventsOf(game, 'reveal');
  assert.equal(reveal.length, 1);
  assert.equal(reveal[0].species, 'raptor');
  assert.equal(reveal[0].side, 'west');
  game.advance(.18);
  assert.ok(game.interact('light', 'west', false));
  game.advance(.18);
  assert.ok(game.interact('light', 'west', true));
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
  test(species + ' holds the blind spot until a successful patrol roll, then retreats', () => {
    const game = nightShift(options);
    waitFor(game, state => Boolean(state.thresholds[side]));
    const animal = game.snapshot().animals[species];
    assert.equal(animal.node, side + '-door');
    game.interact('light', side, true);
    game.advance(.18);
    game.interact('shutter', side);
    game.advance(animal.next - game.snapshot().time - .1);
    assert.ok(game.snapshot().thresholds[side]);
    assert.equal(game.snapshot().danger, 0);
    game.advance(.2);
    assert.equal(game.snapshot().thresholds[side], null);
    assert.equal(animal.node, side === 'west' ? 'visitor' : 'service');
    const cues = game.drainEvents().filter(event => event.side === side && event.species === species);
    assert.deepEqual(cues.map(event => event.type), ['approach', 'reveal']);
    assert.equal(game.snapshot().exits[side].light, false);
  });

  for (const watching of [false, true]) {
    test(species + ' infiltrates with monitor ' + (watching ? 'up' : 'down') + ' and forces a timed attack', () => {
      const game = nightShift(options);
      waitFor(game, state => Boolean(state.thresholds[side]));
      const { doors, animals } = game.snapshot();
      const door = doors[side];
      const next = animals[species].next;
      if (watching) game.interact('monitor');
      game.advance(next - game.snapshot().time - .1);
      assert.equal(game.snapshot().thresholds[side], door);
      game.advance(.2);
      assert.equal(game.snapshot().thresholds[side], null);
      assert.equal(animals[species].node, 'office');
      assert.equal(animals[species].state, 'inside');
      assert.ok(Math.abs(door.breachAt - next) < .01);
      assert.equal(eventsOf(game, 'office-breath').length, 0);
      if (!watching) {
        assert.equal(door.forceAt, undefined);
        game.advance(37);
        assert.equal(game.snapshot().phase, 'survival');
        game.interact('monitor');
      }
      assert.ok(door.forceAt >= door.breachAt + 30);
      game.advance(29);
      assert.equal(game.snapshot().phase, 'survival');
      waitFor(game, state => state.phase === 'attack', 2);
      const { time, attackSide, cause, monitor } = game.snapshot();
      assert.equal(monitor, false);
      assert.equal(cause, species);
      assert.equal(attackSide, side);
      assert.ok(Math.abs(time - door.forceAt - .23) < .11);
      game.advance(3);
      const sequence = ['strike-start', 'impact', 'signal-lost', 'lost'];
      assert.deepEqual(game.drainEvents().map(event => event.type).filter(type => sequence.includes(type)), sequence);
    });
  }

  test(species + ' can enter if the shutter reopens before the next successful roll', () => {
    const game = nightShift(options);
    waitFor(game, state => Boolean(state.thresholds[side]));
    game.interact('shutter', side);
    game.advance(2);
    game.interact('shutter', side);
    waitFor(game, state => state.animals[species].state === 'inside', 4);
    game.interact('shutter', side);
    game.advance(.17);
    game.interact('light', side, true);
    assert.equal(eventsOf(game, 'jammed').length, 2);
    game.interact('monitor');
    game.advance(1);
    game.interact('monitor');
    waitFor(game, state => state.phase === 'attack', 1);
    assert.equal(game.snapshot().cause, species);
  });
}

test('the stalker needs a camera distraction and a clear east shutter to slip inside', () => {
  for (const closed of [false, true]) {
    const game = nightShift({ ...quiet, custom: { carnotaurus: 20 } });
    waitFor(game, state => state.animals.carnotaurus.node === 'east');
    if (closed) game.interact('shutter', 'east');
    game.interact('monitor');
    game.advance(.3);
    game.interact('view', 'east');
    game.advance(4);
    assert.equal(game.snapshot().animals.carnotaurus.node, 'east');
    game.interact('view', 'tour');
    game.advance(3.1);
    assert.equal(game.snapshot().animals.carnotaurus.node, closed ? 'service' : 'office');
    if (!closed) {
      game.advance(10);
      assert.equal(game.snapshot().phase, 'survival');
      game.interact('monitor');
      waitFor(game, state => state.phase === 'attack', 50);
      assert.equal(game.snapshot().cause, 'carnotaurus');
    }
  }
});

test('a charging rex bypasses the doorway reveal and hits directly from the west', () => {
  const game = nightShift({ ...quiet, custom: { rex: 20 } });
  waitFor(game, state => state.chargeProgress !== null);
  game.advance(game.snapshot().charge.until - game.snapshot().time - .1);
  game.interact('light', 'west', true);
  assert.equal(game.snapshot().thresholds.west, null);
  assert.equal(eventsOf(game, 'reveal').length, 0);
  game.advance(.1);
  assert.equal(game.snapshot().phase, 'attack');
  assert.equal(game.snapshot().cause, 'rex');
});

test('standard campaign follows the supplied night and hour activity schedule', () => {
  const levels = game => Object.values(game.snapshot().animals).map(animal => animal.level);
  for (const [index, expected] of [[0,0,0,0], [3,1,0,1], [0,5,1,2], [2,4,1,6], [5,7,3,5], [10,12,4,6]].entries()) {
    const initial = levels(nightShift({ night: index + 1 }));
    if (index === 3) assert.ok([1, 2].includes(initial[2]));
    else assert.deepEqual(initial, expected);
  }
  const first = nightShift({ night: 1, seed: 33 });
  for (const expected of [[0,0,0,0], [1,0,0,0], [2,1,0,1], [3,2,0,2], [3,2,0,2]]) {
    first.advance(90);
    assert.deepEqual(levels(first), expected);
  }
});

test('watching transfer cannot hold the ordinary patrols, and camera loss stays on the affected feed', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20, dilophosaurus: 20 } });
  game.interact('monitor');
  game.advance(5);
  assert.equal(game.snapshot().animals.raptor.node, 'visitor');
  assert.equal(game.snapshot().animals.dilophosaurus.node, 'visitor');
  assert.ok(game.snapshot().dropout);
  assert.ok(eventsOf(game, 'dropout').length >= 1);
  game.interact('view', 'tour');
  game.advance(.5);
  assert.equal(game.snapshot().interference, false);
  game.interact('view', 'pen');
  game.advance(.5);
  assert.equal(game.snapshot().dropout, true);
  game.advance(5);
  assert.equal(game.snapshot().dropout, false);
});

test('empty reserve produces the breaker, footsteps, presence, silence and attack in order', () => {
  const game = nightShift(quiet);
  for (const side of ['west', 'east']) { game.interact('shutter', side); game.advance(.2); }
  game.advance(260);
  const cues = ['dead-power', 'footstep', 'footstep', 'outage-presence', 'outage-silence', 'strike-start', 'impact', 'lost'];
  assert.deepEqual(game.drainEvents().map(event => event.type).filter(type => cues.includes(type)), cues);
});

for (const [species, side] of [['raptor', 'west'], ['dilophosaurus', 'east']]) {
  test(species + ' stays outside through failed rolls even if the shutter is closed', () => {
    const game = nightShift({ ...quiet, seed: 2, custom: { [species]: 7 } });
    waitFor(game, state => Boolean(state.thresholds[side]), 130);
    game.interact('shutter', side);
    game.advance(21);
    assert.equal(game.snapshot().thresholds[side].species, species);
    const rolls = game.diagnostics().events.filter(event => event.node === side + '-door');
    assert.equal(rolls.length, 4);
    assert.ok(rolls.every(event => event.roll > event.level));
    game.interact('shutter', side);
    game.advance(5);
    assert.equal(game.snapshot().animals[species].state, 'inside');
  });
}

test('any camera suppresses the rex until a seeded cooldown expires', () => {
  for (const channel of ['pen', 'power', 'maintenance']) {
    const game = nightShift({ ...quiet, custom: { rex: 20 } });
    game.interact('monitor');
    game.advance(.3);
    if (channel !== 'pen') game.interact('view', channel);
    game.advance(55);
    assert.equal(game.snapshot().rexStage, 0);
    game.interact('monitor');
    const cooldown = game.diagnostics().rexCheckedUntil - game.snapshot().time;
    assert.ok(cooldown >= .83 && cooldown <= 17.5);
    game.advance(cooldown - .02);
    assert.equal(game.snapshot().rexStage, 0);
    game.advance(5.1);
    assert.equal(game.snapshot().rexStage, 1);
  }
});

test('a cleared enclosure leads to a road-triggered sprint or an automatic charge', () => {
  for (const watch of [true, false]) {
    const game = nightShift({ ...quiet, custom: { rex: 20 } });
    waitFor(game, state => state.animals.rex.state === 'escaped');
    assert.equal(game.snapshot().animals.rex.node, 'blind');
    game.interact('monitor');
    game.advance(.4);
    game.interact('view', 'rex');
    game.advance(1);
    assert.equal(game.snapshot().chargeProgress, null);
    if (watch) game.interact('view', 'tour');
    waitFor(game, state => Boolean(state.charge), watch ? 1 : 25);
    const charge = game.snapshot().charge;
    assert.equal(game.snapshot().animals.rex.node, 'tour');
    assert.ok(Math.abs(charge.until - charge.arrived - (watch ? 1.67 : 5.05)) < .01);
    if (!watch) assert.ok(Math.abs(charge.until - game.snapshot().animals.rex.runAt) < .02);
    waitFor(game, state => state.phase === 'attack', 6);
    assert.equal(game.snapshot().monitor, false);
    assert.equal(game.snapshot().cause, 'rex');
  }
});

test('a tuned camera cancels a pending stalker move before it commits', () => {
  const game = nightShift({ ...quiet, seed: 1, custom: { carnotaurus: 6 } });
  game.advance(3.1);
  const animal = game.snapshot().animals.carnotaurus;
  assert.ok(animal.advanceAt > 9);
  game.interact('monitor');
  game.advance(10);
  assert.equal(animal.advanceAt, undefined);
  assert.equal(animal.node, 'pen');
});

test('the power feed echo can be cleared with the monitor, even behind two shutters', () => {
  for (const dismiss of [true, false]) {
    const game = nightShift({ ...quiet, seed: 335 });
    game.advance(420);
    game.interact('shutter', 'east');
    game.advance(.17);
    game.interact('shutter', 'west');
    game.interact('monitor');
    game.advance(.4);
    game.interact('view', 'power');
    game.advance(.6);
    assert.ok(game.snapshot().tapeBleed);
    game.interact('monitor');
    assert.ok(game.snapshot().echo);
    game.advance(3);
    if (dismiss) game.interact('monitor');
    game.advance(2.2);
    assert.equal(game.snapshot().echo, false);
    assert.equal(game.snapshot().cause, dismiss ? null : 'signal');
  }
});

test('dawn cannot cancel a scream that already started', () => {
  const game = nightShift({ ...quiet, seed: 335 });
  game.advance(533);
  game.interact('monitor');
  game.advance(.4);
  game.interact('view', 'power');
  game.advance(1.5);
  game.interact('monitor');
  game.advance(5.05);
  assert.equal(game.snapshot().phase, 'attack');
  game.advance(5);
  assert.deepEqual(game.drainEvents().map(event => event.type).filter(type =>
    ['impact', 'morning', 'lost', 'won'].includes(type)), ['impact', 'lost']);
});

test('a charge and an ordinary west intrusion can overlap without replacing either actor', () => {
  const game = nightShift({ ...quiet, custom: { rex: 20, raptor: 20 } });
  waitFor(game, state => Boolean(state.charge), 46);
  assert.equal(game.snapshot().doors.west.species, 'raptor');
  assert.equal(game.snapshot().charge.species, 'rex');
  game.advance(5.2);
  assert.equal(game.snapshot().cause, 'rex');
});

test('an unobserved intrusion can last through sunrise with working controls on the other side', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20 } });
  waitFor(game, state => Boolean(state.doors.west?.breachAt));
  assert.equal(game.snapshot().danger, 0);
  assert.ok(game.interact('light', 'east', true));
  game.advance(.2);
  assert.ok(game.snapshot().exits.east.light);
  game.interact('light', 'east', false);
  game.advance(550);
  const events = game.drainEvents();
  assert.ok(events.some(e => e.type === 'won'));
  assert.ok(events.some(e => e.type === 'office-breath'));
  assert.ok(events.every(e => !('caption' in e) && e.type !== 'impact'));
});

test('tuning into an ongoing run shortens the remaining road without jumping backwards', () => {
  const game = nightShift({ ...quiet, custom: { rex: 20 } });
  waitFor(game, state => Boolean(state.charge));
  game.interact('monitor');
  game.advance(1);
  const before = game.snapshot();
  game.interact('view', 'tour');
  game.advance(.01);
  const after = game.snapshot();
  assert.ok(Math.abs(after.chargeProgress - before.chargeProgress) < .01);
  assert.ok(Math.abs(after.charge.until - after.time - 1.67) < .001);
  game.advance(1.67);
  assert.equal(game.snapshot().phase, 'attack');
});

test('two intruders share one monitor drop and the first breach owns the attack', () => {
  const game = nightShift({ ...quiet, custom: { raptor: 20, dilophosaurus: 20 } });
  waitFor(game, state => state.doors.west?.breachAt && state.doors.east?.breachAt);
  const { west, east } = game.snapshot().doors;
  game.interact('monitor');
  game.advance(29.99);
  assert.ok(game.snapshot().monitor);
  game.advance(.01);
  assert.equal(game.snapshot().monitor, false);
  assert.equal(game.snapshot().monitorMoving, true);
  game.advance(.23);
  assert.equal(game.snapshot().cause, west.breachAt <= east.breachAt ? west.species : east.species);
  assert.equal(eventsOf(game, 'impact').length, 1);
});

test('each attack cuts the synchronized scream to static and then to loss', () => {
  const game = nightShift({ free: true });
  for (const species of ['raptor', 'dilophosaurus', 'carnotaurus', 'rex']) {
    game.trigger('attack');
    const [start, impact] = game.drainEvents().filter(e => ['strike-start', 'impact'].includes(e.type));
    assert.equal(start.at, impact.at);
    assert.equal(impact.species, species);
    game.advance(.78);
    assert.equal(game.snapshot().attackSignal, 1);
    game.advance(.01);
    assert.equal(game.snapshot().attackSignal, 2);
    game.advance(1);
    assert.equal(eventsOf(game, 'lost').length, 1);
  }
});
