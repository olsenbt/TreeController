import { calls } from './jurassic-orientation.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export const standardMinutes = 9;
export const durations = [4, 6, standardMinutes, 12, 18, 24];
export const controlTravel = { shutter: .24, raise: .27, lower: .23, panel: .167 };

export const cameras = [
  ['pen', 'Transfer compound', 52, 16, 'camera-transfer-compound'],
  ['rex', 'T. rex isolation enclosure', 19, 22, 'camera-rex'],
  ['visitor', 'Visitor center', 39, 36, 'visitor'],
  ['carno', 'Freight tunnel', 79, 12, 'service'],
  ['tour', 'West tour road', 18, 55, 'tour'],
  ['dilo', 'Quarantine annex', 65, 45, 'dilo'],
  ['maintenance', 'Feeding bay', 85, 31, 'maintenance', true],
  ['service', 'East service road', 82, 61, 'lodging'],
  ['west', 'West checkpoint', 31, 77, 'west'],
  ['east', 'East checkpoint', 65, 78, 'east'],
  ['power', 'Power station', 42, 58, 'power'],
].map(([id, name, x, y, art, audioOnly], index) => ({
  id, name, x, y, art, audioOnly, number: String(index + 1).padStart(2, '0'),
}));

export const connections = {
  pen: ['visitor', 'carno'], rex: ['tour'], visitor: ['pen', 'tour', 'dilo', 'power'],
  carno: ['pen', 'maintenance'], tour: ['rex', 'visitor', 'west', 'power'], dilo: ['visitor', 'maintenance', 'service'],
  maintenance: ['dilo', 'carno', 'service'], service: ['dilo', 'maintenance', 'east', 'power'],
  west: ['tour'], east: ['service'], power: ['service', 'visitor', 'tour'],
};

export const nights = [
  { name: 'Holiday cover', levels: { raptor: 0, dilophosaurus: 0, carnotaurus: 0, rex: 0 } },
  { name: 'Open circuits', levels: { raptor: 3, dilophosaurus: 1, carnotaurus: 0, rex: 1 } },
  { name: 'Perimeter walk', levels: { raptor: 0, dilophosaurus: 5, carnotaurus: 1, rex: 2 } },
  { name: 'Dead channel', levels: { raptor: 2, dilophosaurus: 4, carnotaurus: 1, rex: 6 } },
  { name: 'Last relief', levels: { raptor: 5, dilophosaurus: 7, carnotaurus: 3, rex: 5 } },
  { name: 'Unscheduled return', levels: { raptor: 10, dilophosaurus: 12, carnotaurus: 4, rex: 6 } },
];

export const customNight = nights.length + 1;
export const nightSpecies = { raptor: 'Velociraptor', dilophosaurus: 'Dilophosaurus', carnotaurus: 'Carnotaurus', rex: 'T. rex' };
export const standardCustom = { ...nights.at(-1).levels };

export const difficulties = {
  low: { label: 'Low', hint: 'Reduced animal activity', level: -2, drain: .88 },
  standard: { label: 'Standard', hint: 'Balanced patrols', level: 0, drain: 1 },
  severe: { label: 'Severe', hint: 'Aggressive predators', level: 2, drain: 1.08 },
  critical: { label: 'Critical', hint: 'Relentless patrols', level: 4, drain: 1.09 },
};

export const scenarios = {
  calm: 'Normal operations', thunder: 'Tropical thunderstorm', grid: 'Grid failure',
  generator: 'Emergency generator', raptor: 'Raptor breakout', dilo: 'Dilophosaurus interference',
  rex: 'T. rex breakout', approach: 'East checkpoint ambush', signal: 'Foreign transmission', entrance: 'West entrance encounter', window: 'East window encounter',
  charge: 'T. rex charge', blackout: 'Auxiliary blackout', lockdown: 'Emergency lockdown',
  attack: 'Dinosaur attack', rescue: 'Helicopter evacuation', opening: 'Park grand opening', holiday: 'Winter operations',
};

const patrols = {
  raptor: { home: 'pen', pose: .50, interval: 4.97, side: 'west', route: {
    pen: ['visitor'], visitor: ['tour', 'tour', 'power'], power: ['tour'], tour: ['west', 'west', 'visitor'],
  } },
  dilophosaurus: { home: 'pen', pose: .78, interval: 4.98, side: 'east', route: {
    pen: ['visitor'], visitor: ['dilo'], dilo: ['maintenance', 'service'],
    maintenance: ['service', 'service', 'dilo'], service: ['east', 'east', 'east', 'dilo'],
  } },
  carnotaurus: { home: 'pen', pose: .17, interval: 3.02, side: 'east', route: {
    pen: ['carno'], carno: ['maintenance'], maintenance: ['service'], service: ['east'],
  } },
  rex: { home: 'rex', pose: .24, interval: 5.01, side: 'west' },
};
const stepSize = .01;
// Cumulative night-hour adjustments from the supplied activity table.
const boosts = {
  raptor: [0, 0, 1, 2, 3, 3],
  dilophosaurus: [0, 0, 0, 1, 2, 2],
  rex: [0, 0, 0, 1, 2, 2],
};
const rexPoses = [.24, .68, .79, .92];
export const attackBeat = { static: .79, end: 1.79 };

export function nightShift({ minutes = standardMinutes, difficulty = 'standard', intro = true, free = false,
  night = 1, seed = Date.now(), custom = standardCustom, debug = false } = {}) {
  night = free ? 5 : clamp(Math.floor(night) || 1, 1, customNight);
  const isCustom = night === customNight;
  const rules = isCustom ? difficulties.standard : difficulties[difficulty] || difficulties.standard;
  const levels = isCustom
    ? Object.fromEntries(Object.keys(nightSpecies).map(key => [key, clamp(Math.floor(Number(custom?.[key])) || 0, 0, 20)]))
    : nights[night - 1].levels;
  const duration = (durations.includes(minutes) ? minutes : standardMinutes) * 60;
  let randomState = (Number(seed) + night * 2654435761) >>> 0;
  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }
  const range = (min, max) => min + random() * (max - min);
  const sample = list => list[Math.floor(random() * list.length)];
  const tempo = Math.sqrt(duration / (standardMinutes * 60));
  // Audio cadence and camera use must never consume a patrol roll.
  let signalSeed = randomState ^ 0x7115ac;
  function signalRange(low, high) {
    signalSeed = (Math.imul(signalSeed, 22695477) + 1) >>> 0;
    return low + (high - low) * signalSeed / 4294967296;
  }
  const extraCarno = night === 4 && random() < .5 ? 1 : 0;
  const exits = { west: { shutter: false, light: false }, east: { shutter: false, light: false } };
  const shutters = { west: { from: 0, since: 0, until: 0 }, east: { from: 0, since: 0, until: 0 } };
  const doors = { west: null, east: null };
  function activityAt(species, hour) {
    if (isCustom) return levels[species];
    const level = levels[species] + (species === 'carnotaurus' ? extraCarno : boosts[species][hour]);
    return level ? clamp(level + rules.level, 1, 20) : 0;
  }
  const animals = Object.fromEntries(Object.entries(patrols).map(([species, patrol]) => [species, {
    species, node: patrol.home, pose: patrol.pose, next: patrol.interval * tempo, state: 'contained',
    level: activityAt(species, 0),
  }]));
  const events = [];
  const journal = [];
  let time = 0, elapsed = 0, accumulator = 0, power = 100, phase = 'survival';
  let phaseAt = 0, camera = 'pen', monitor = false, interference = 0, charge, outage, cause = null;
  let monitorReadyAt = 0, panelReadyAt = 0, nextBreath = Infinity;
  let storm = false, script = null, ended = false;
  let rexStage = 0, rexCheckedUntil = 0, observingSince = 0, charges = 0, jamsUntil = 0, rolled = 0;
  let nextWeather = range(33, 68), attackSide, attackSignal = 0;
  let anomalyAt = !free && night >= 3 && random() < .012 ? duration * range(.48, .81) : Infinity;
  let anomalyUntil = 0, nextFeeding = 0, tapeArmed = false, echoUntil = 0;
  const feedLoss = {};
  let jumpUntil = 0, jumpCamera;
  const roadLive = () => Boolean(charge && (camera === 'tour' || camera === 'west'));
  const dropout = () => !roadLive() && time < (feedLoss[camera] || 0);
  const disrupted = () => time < interference || dropout();
  const tuned = node => monitor && camera === node && time >= observingSince && !disrupted()
    && !(camera === 'service' && time < jamsUntil);
  const progress = () => free ? Math.min(.99, (time - phaseAt) / 250) : elapsed / duration;

  function emit(type, details = {}) {
    const event = { type, at: time, ...details };
    events.push(event);
    record(event);
  }
  function record(entry) {
    if (!debug) return;
    if (journal.length >= 250) journal.shift();
    journal.push(entry);
  }
  function setPhase(value) {
    phase = value;
    phaseAt = time;
    emit(value);
  }
  function clearControls() {
    tapeArmed = false;
    echoUntil = anomalyUntil = 0;
    monitor = false;
    monitorReadyAt = panelReadyAt = time;
    nextBreath = Infinity;
    for (const [key, side] of Object.entries(exits)) {
      side.light = side.shutter = false;
      shutters[key] = { from: 0, since: time, until: time };
    }
  }
  function shutterPosition(side) {
    const { from, since, until } = shutters[side];
    const target = Number(exits[side].shutter);
    if (time >= until) return target;
    return from + (target - from) * (time - since) / (until - since);
  }
  function shutterDraw(side) {
    return exits[side].shutter || shutterPosition(side) > 0;
  }
  function moveShutter(side, target) {
    const from = shutterPosition(side);
    exits[side].shutter = target;
    shutters[side] = { from, since: time, until: time + controlTravel.shutter * Math.abs(Number(target) - from) };
  }
  function resetPatrolClocks() {
    for (const animal of Object.values(animals)) animal.next = time + patrols[animal.species].interval * tempo;
  }
  function beginGrid() {
    clearControls();
    setPhase('grid');
    emit('fault');
  }
  function startEmergency() {
    power = 100;
    setPhase('survival');
    resetPatrolClocks();
    emit('dispatch');
  }
  function beginRescue() {
    elapsed = duration;
    cause = attackSide = null;
    charge = doors.west = doors.east = outage = null;
    clearControls();
    setPhase('rescue');
    if (free) emit('arrival');
    else emit('morning');
  }
  function attack(species, side) {
    cause = species;
    attackSide = side;
    attackSignal = 1;
    clearControls();
    charge = doors.west = doors.east = outage = null;
    setPhase('attack');
    emit('strike-start', { species, side });
    emit('impact', { species, side });
  }
  function move(animal, node, pose = range(.19, .81)) {
    const from = animal.node;
    const { species } = animal;
    if (monitor && from !== node && (from === camera || node === camera)
        && (species === 'raptor' || species === 'dilophosaurus') && camera !== 'maintenance') {
      // Re-selecting a disrupted feed cannot bypass the damaged frames.
      feedLoss[camera] = time + signalRange(2.7, 5);
      emit('dropout', { camera, species });
    }
    animal.node = node;
    animal.pose = pose;
    if (species === 'dilophosaurus') {
      if (from === 'maintenance') {
        emit('feeding-end');
      }
      if (node === 'maintenance') nextFeeding = time;
    }
    if (animal.state === 'roaming' && (node === 'west' || node === 'east') && species !== 'carnotaurus') {
      animal.twitch = night >= 4 && signalRange(0, 1) < .45;
      emit('approach', { side: node, species });
    }
  }

  function atThreshold(side) {
    const door = doors[side];
    return door && door.breachAt === undefined ? door : null;
  }
  function revealDoor(door) {
    if (!door || door.revealedAt !== undefined || !exits[door.side].light || atThreshold(door.side) !== door) return;
    door.revealedAt = time;
    emit('reveal', { side: door.side, species: door.species });
  }
  function enterDoor(animal, side) {
    animal.state = 'at_entrance';
    move(animal, side + '-door', animal.pose);
    exits[side].light = false;
    doors[side] = { species: animal.species, side, arrived: time };
  }
  function resolveDoor(animal, side) {
    const door = doors[side];
    // A successful roll commits the encounter. Settle it once the motor stops.
    if (time + 1e-8 < shutters[side].until) {
      door.waiting = true;
      return;
    }
    delete door.waiting;
    exits[side].light = false;
    if (exits[side].shutter || free) {
      doors[side] = null;
      animal.state = 'roaming';
      move(animal, side === 'west' ? 'visitor' : 'service');
      record({ type: 'retreat', at: time, side, species: animal.species });
      return;
    }
    door.breachAt = time;
    if (monitor) door.forceAt = time + 30;
    nextBreath = Math.min(nextBreath, time + 5);
    animal.state = 'inside';
    move(animal, 'office', animal.pose);
  }
  function pendingDoor() {
    const west = doors.west?.breachAt ?? Infinity;
    const east = doors.east?.breachAt ?? Infinity;
    if (west === Infinity && east === Infinity) return null;
    return west <= east ? doors.west : doors.east;
  }
  function lowerMonitor() {
    monitor = false;
    monitorReadyAt = time + controlTravel.lower;
    emit('monitor', { on: false });
    const inside = pendingDoor();
    if (inside) inside.strikeAt = monitorReadyAt;
  }
  function advanceIntrusions() {
    for (const side of ['west', 'east']) {
      const door = doors[side];
      if (door?.waiting) resolveDoor(animals[door.species], side);
    }
    const door = pendingDoor();
    if (!door) return;
    if (monitor && time + 1e-8 >= door.forceAt) lowerMonitor();
    if (door.strikeAt !== undefined) {
      if (time + 1e-8 >= door.strikeAt) attack(door.species, door.side);
    } else if (time >= nextBreath) {
      nextBreath += 5;
      if (signalRange(0, 3) < 1) emit('office-breath', { species: door.species, rate: signalRange(.68, 1.07) });
    }
  }

  function trackRaptor(animal) {
    if (animal.node === 'west') enterDoor(animal, 'west');
    else move(animal, sample(patrols.raptor.route[animal.node]));
  }
  function trackDilo(animal) {
    if (animal.node === 'east') {
      enterDoor(animal, 'east');
      return;
    }
    const next = sample(patrols.dilophosaurus.route[animal.node]);
    move(animal, next);
    if (next === 'service' && random() < .20) {
      jamsUntil = time + range(2, 5);
      if (monitor && camera === 'service') emit('jam');
    }
  }

  function trackCarno(animal) {
    if (animal.node === 'pen' && [animals.raptor, animals.dilophosaurus].some(other =>
      other.node === 'pen' && (!isCustom || other.level > 0))) return;
    if (animal.node === 'east') {
      if (!monitor || camera === 'east' || time < monitorReadyAt) return;
      if (shutterPosition('east') === 1 || free) {
        move(animal, 'service');
        emit('recede', { side: 'east' });
      } else {
        animal.state = 'inside';
        move(animal, 'office', animal.pose);
        animal.checkAt = time + 1;
      }
      return;
    }
    if (!tuned(animal.node) && animal.advanceAt === undefined) {
      animal.advanceAt = time + Math.max(0, 10 - animal.level) * 5 / 3 * tempo;
    }
  }
  function advanceStalker(animal) {
    if (animal.state === 'inside') {
      if (monitor) animal.checkAt = time + 1;
      else if (time >= animal.checkAt) {
        animal.checkAt += 1;
        if (random() < .25) attack(animal.species, 'east');
      }
      return;
    }
    if (animal.advanceAt === undefined) return;
    if (tuned(animal.node)) {
      delete animal.advanceAt;
    } else if (time >= animal.advanceAt) {
      delete animal.advanceAt;
      move(animal, patrols.carnotaurus.route[animal.node][0]);
      emit('stalk', { species: animal.species, side: 'east' });
    }
  }

  function trackRex(animal) {
    if (monitor || time < rexCheckedUntil) return;
    if (rexStage < rexPoses.length - 1) {
      move(animal, 'rex', rexPoses[++rexStage]);
      if (rexStage === 3) emit('isolation-gate', { side: 'west' });
    } else {
      animal.state = 'escaped';
      animal.runAt = time + 25;
      move(animal, 'blind', animal.pose);
    }
  }
  function startCharge(duration) {
    const animal = animals.rex;
    animal.state = 'charging';
    move(animal, 'tour');
    charge = { side: 'west', species: 'rex', charge: true, arrived: time, audioAt: time, until: time + duration };
    emit('charge', { side: 'west', species: 'rex', duration });
  }
  function advanceRex(animal) {
    if (animal.state === 'escaped') {
      // The automatic run ends at the escape deadline, including its audible approach.
      if (monitor && camera === 'tour') startCharge(1.67);
      else if (time >= animal.runAt - 5.05) startCharge(5.05);
    }
    if (!charge) return;
    if (monitor && camera === 'tour' && charge.until - time > 1.67 + 1e-8) {
      const progress = (time - charge.arrived) / (charge.until - charge.arrived);
      charge.audioAt = time;
      charge.until = time + 1.67;
      charge.arrived = charge.until - 1.67 / (1 - progress);
      emit('charge', { side: 'west', species: 'rex', duration: 1.67 });
    }
    const progress = (time - charge.arrived) / (charge.until - charge.arrived);
    if (progress >= .52 && animal.node !== 'west') move(animal, 'west');
    if (time + 1e-8 < charge.until) return;
    if (monitor) lowerMonitor();
    if (shutterPosition('west') === 1) {
      const cost = 1 + 5 * charges++;
      emit('strike', { species: 'rex', side: 'west', cost });
      if (!free) power = Math.max(0, power - cost);
      if (!power) { beginBlackout('west'); return; }
    } else if (!free) {
      attack('rex', 'west');
      return;
    }
    charge = null;
    rexStage = Math.floor(random() * 2);
    animal.state = 'contained';
    move(animal, 'rex', rexPoses[rexStage]);
    animal.next = time + patrols.rex.interval * tempo;
  }
  const track = { raptor: trackRaptor, dilophosaurus: trackDilo, carnotaurus: trackCarno, rex: trackRex };

  function roam() {
    const hour = Math.min(5, Math.floor(progress() * 6 + 1e-8));
    const activeScript = script === 'dilo' ? 'dilophosaurus' : script === 'approach' ? 'carnotaurus' : script;
    for (const animal of Object.values(animals)) {
      const { species } = animal;
      const patrol = patrols[species];
      animal.level = script ? (species === activeScript ? 20 : 0)
        : activityAt(species, hour);
      if (time + 1e-8 < animal.next || ['inside', 'escaped', 'charging'].includes(animal.state)) continue;
      animal.next += patrol.interval * tempo;
      const roll = Math.floor(random() * 20) + 1;
      record({ type: 'roll', at: time, species, roll, level: animal.level, node: animal.node });
      if (roll > animal.level) continue;
      if (animal.state === 'at_entrance') resolveDoor(animal, patrol.side);
      else {
        animal.state = 'roaming';
        track[species](animal);
      }
    }
    advanceStalker(animals.carnotaurus);
    if (phase === 'survival') advanceRex(animals.rex);
  }

  function danger() {
    if (phase !== 'survival') return 0;
    if (echoUntil) return 1;
    // A stationary animal in a blind spot gets no locator loop.
    const nearby = Object.values(animals).filter(animal => ['service', 'east', 'tour', 'west'].includes(animal.node)).length;
    return Math.min(1, nearby * .29 + rexStage * .12);
  }

  function beginBlackout(impactSide) {
    power = 0;
    clearControls();
    charge = doors.west = doors.east = null;
    function waitInDark() {
      let seconds = 5;
      while (seconds < 20 && random() >= .2) seconds += 5;
      return seconds;
    }
    const delay = waitInDark();
    outage = { stage: 'quiet', species: 'rex', side: 'west', at: time + delay, length: waitInDark(), start: time,
      footsteps: 0, stepAt: time + delay * .37 };
    setPhase('blackout');
    emit('dead-power', { side: impactSide, impact: Boolean(impactSide) });
  }
  function advanceBlackout() {
    if (outage.stage === 'quiet' && outage.footsteps < 2 && time >= outage.stepAt) {
      emit('footstep', { side: outage.side, strength: .27 + outage.footsteps++ * .15 });
      outage.stepAt += (outage.at - outage.start) * .38;
    }
    if (time < outage.at) return;
    if (outage.stage === 'quiet') {
      outage.stage = 'eyes';
      outage.start = time;
      outage.at = time + outage.length;
      emit('outage-presence', { side: outage.side, species: outage.species });
    } else if (outage.stage === 'eyes') {
      outage.stage = 'silence';
      outage.at = time + range(2.1, 5.0);
      emit('outage-silence');
    } else {
      attack(outage.species, outage.side);
    }
  }
  function loads() {
    const lights = Object.values(exits).filter(side => side.light).length;
    const motors = Object.keys(exits).filter(shutterDraw).length;
    const scale = rules.drain * (1 + .023 * (Math.min(night, nights.length) - 1)) * 12 / duration;
    return { baseline: 4.2 * scale, monitor: 4.4 * Number(monitor) * scale,
      shutters: 8.2 * motors * scale, lights: 6 * lights * scale };
  }

  function tick(dt) {
    time = Math.round((time + dt) * 100) / 100;
    const age = time - phaseAt;
    if (phase === 'grid' && age >= 3.6) startEmergency();
    if (phase === 'rescue' || phase === 'attack') {
      if (phase === 'attack' && attackSignal === 1 && age + 1e-8 >= attackBeat.static) {
        attackSignal = 2;
        emit('signal-lost');
      }
      if (age + 1e-8 >= (phase === 'attack' ? attackBeat.end : free ? 10 : 4.2)) {
        ended = true;
        emit(phase === 'rescue' ? 'won' : 'lost', { species: cause, night });
      }
      return;
    }
    if (phase === 'normal' || phase === 'survival') {
      if (time >= nextWeather && !charge && !doors.west && !doors.east) {
        nextWeather = time + range(43, 78);
        emit('thunder', { strength: range(.18, .43) });
      }
    }
    if (phase !== 'survival' && phase !== 'blackout') return;
    if (!free) {
      elapsed = Math.min(duration, time);
      if (duration - elapsed < .0001) { beginRescue(); return; }
      if (phase === 'survival') {
        power = Math.max(0, power - Object.values(loads()).reduce((sum, rate) => sum + rate, 0) * dt);
        if (power === 0) beginBlackout();
      }
    }
    if (phase === 'blackout') { advanceBlackout(); return; }
    advanceIntrusions();
    if (phase !== 'survival') return;
    if (echoUntil && time >= echoUntil) {
      if (!free) { attack('signal', ''); return; }
      echoUntil = 0;
    }
    roam();
    if (phase !== 'survival') return;
    if (animals.dilophosaurus.node === 'maintenance' && time >= nextFeeding) {
      const close = tuned('maintenance');
      emit('feeding', { side: 'east', close });
      nextFeeding = time + signalRange(2.6, 6.4);
    }
    if (camera === 'west' || camera === 'east') {
      const patrol = camera === 'west' ? animals.raptor : animals.dilophosaurus;
      if (patrol.twitch && patrol.node === camera && tuned(camera)) {
        patrol.twitch = false;
        jumpCamera = camera;
        jumpUntil = time + .32;
        emit('tracking-jump', { side: camera });
      }
    }
    if (tuned('power') && time >= anomalyAt) {
      anomalyAt = Infinity;
      anomalyUntil = time + .95;
      tapeArmed = true;
      emit('tape-bleed');
    }
  }

  function advance(seconds) {
    if (ended || !Number.isFinite(seconds) || seconds <= 0) return;
    accumulator += seconds;
    const steps = Math.floor((accumulator + 1e-9) / stepSize);
    accumulator -= steps * stepSize;
    for (let index = 0; index < steps && !ended; index++) tick(stepSize);
  }
  function interact(type, key, value) {
    if (ended || !['normal', 'survival'].includes(phase) || time < monitorReadyAt) return false;
    if (type === 'view' && monitor && cameras.some(item => item.id === key) && key !== camera) {
      if (key === 'maintenance' && animals.dilophosaurus.node === key) nextFeeding = time + .43;
      camera = key;
      interference = time + .26;
      observingSince = time + .40;
      emit('switch');
      return true;
    }
    if (type === 'monitor') {
      exits.west.light = exits.east.light = false;
      if (!monitor) {
        monitor = true;
        monitorReadyAt = time + controlTravel.raise;
        const inside = pendingDoor();
        if (inside) inside.forceAt = time + 30;
        echoUntil = 0;
        if (camera === 'maintenance' && animals.dilophosaurus.node === camera) nextFeeding = time + .46;
        interference = time + .28;
        observingSince = time + .45;
        emit('monitor', { on: true });
      } else {
        lowerMonitor();
        rexCheckedUntil = time + signalRange(.83, 17.5);
        if (tapeArmed) {
          tapeArmed = false;
          echoUntil = time + 5;
          emit('echo');
        }
      }
      return true;
    }
    if (!Object.hasOwn(exits, key) || monitor || time < panelReadyAt || !['light', 'shutter'].includes(type)) return false;
    const entry = exits[key];
    panelReadyAt = time + controlTravel.panel;
    if (doors[key]?.breachAt !== undefined) {
      emit('jammed', { side: key });
      return true;
    }
    if (type === 'light' && entry.light !== value) {
      if (value) exits[key === 'west' ? 'east' : 'west'].light = false;
      entry.light = value;
      emit('light', { side: key, on: value });
      if (value) revealDoor(atThreshold(key));
      return true;
    }
    if (type !== 'shutter') return false;
    moveShutter(key, !entry.shutter);
    emit('shutter', { side: key, on: entry.shutter });
    return true;
  }

  function trigger(key) {
    if (!free || !Object.hasOwn(scenarios, key)) return false;
    ended = false;
    cause = null;
    power = 100;
    attackSignal = 0;
    attackSide = undefined;
    charge = doors.west = doors.east = outage = null;
    clearControls();
    for (const animal of Object.values(animals)) {
      const patrol = patrols[animal.species];
      delete animal.advanceAt;
      Object.assign(animal, { node: patrol.home, pose: patrol.pose, state: 'contained', level: 0 });
    }
    resetPatrolClocks();
    rexStage = rexCheckedUntil = observingSince = jamsUntil = interference = charges = 0;
    for (const key of Object.keys(feedLoss)) delete feedLoss[key];
    anomalyAt = Infinity;
    jumpUntil = 0;
    camera = 'pen';
    script = key;
    storm = key === 'thunder';
    setPhase(['calm', 'thunder', 'opening', 'holiday'].includes(key) ? 'normal' : 'survival');
    if (key === 'grid') beginGrid();
    if (key === 'generator') startEmergency();
    if (key === 'blackout') beginBlackout();
    if (key === 'thunder') emit('thunder', { strength: .68 });
    if (key === 'raptor' || key === 'rex' || key === 'dilo') {
      const species = key === 'dilo' ? 'dilophosaurus' : key;
      const animal = animals[species];
      animal.state = 'roaming';
      animal.next = time + 4;
      move(animal, key === 'dilo' ? 'service' : key === 'rex' ? 'rex' : patrols[species].home, patrols[species].pose);
      emit('call', { species });
      if (key === 'dilo') {
        monitor = true;
        camera = 'service';
        jamsUntil = time + 9;
        emit('jam');
      }
    }
    if (key === 'approach') {
      animals.carnotaurus.state = 'roaming';
      move(animals.carnotaurus, 'east');
      emit('stalk', { side: 'east' });
    }
    if (key === 'signal') {
      monitor = true;
      camera = 'power';
      anomalyAt = time + .5;
    }
    if (key === 'window') enterDoor(animals.dilophosaurus, 'east');
    if (key === 'entrance') enterDoor(animals.raptor, 'west');
    if (key === 'charge') startCharge(6.5);
    if (key === 'lockdown') { moveShutter('west', true); moveShutter('east', true); emit('lockdown'); }
    if (key === 'attack') {
      const species = ['raptor', 'dilophosaurus', 'carnotaurus', 'rex'][rolled++ % 4];
      attack(species, patrols[species].side);
    }
    if (key === 'rescue') beginRescue();
    if (key === 'opening') emit('opening');
    if (key === 'holiday') emit('holiday');
    return true;
  }

  if (intro && !free && calls[night - 1]) emit('call-start', { night });
  return {
    advance, interact, trigger,
    drainEvents: () => events.splice(0),
    diagnostics() {
      if (!debug) return null;
      return { seed, night, time, elapsed, duration, phase, power, loads: ['normal', 'survival'].includes(phase) ? loads() : {},
        camera, monitor, monitorReadyAt, exits, shutters, animals, doors, charge, rexStage, rexCheckedUntil, outage, events: journal.slice() };
    },
    snapshot() {
      return { phase, phaseAge: time - phaseAt, elapsed, duration, time, power, monitor, camera, night,
        monitorMoving: time < monitorReadyAt,
        thresholds: { west: atThreshold('west'), east: atThreshold('east') },
        shutterMotion: Object.fromEntries(Object.entries(shutters).map(([side, motion]) => [side, {
          position: shutterPosition(side), draw: shutterDraw(side), duration: motion.until - motion.since,
        }])),
        interference: disrupted(), dropout: dropout(), trackingJump: camera === jumpCamera && time < jumpUntil, animals, exits, doors, block: camera === 'service' && jamsUntil > time ? 'obscured' : null,
        chargeProgress: charge ? clamp((time - charge.arrived) / (charge.until - charge.arrived)) : null,
        charge, rexStage, danger: danger(), echo: Boolean(echoUntil), outage, free, ended, cause, attackSide, attackSignal, script, storm,
        tapeBleed: camera === 'power' && anomalyUntil > time };
    },
  };
}
