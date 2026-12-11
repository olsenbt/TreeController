import { clamp } from './jurassic-world.js';

export const cameras = [
  ['pen', 'Transfer pens', 52, 16, 'camera-pen'],
  ['rex', 'T. rex holding enclosure', 26, 22, 'camera-rex'],
  ['visitor', 'Visitor center', 46, 36, 'visitor'],
  ['carno', 'Freight tunnel', 75, 17, 'service'],
  ['tour', 'West tour road', 27, 55, 'tour'],
  ['dilo', 'Quarantine annex', 65, 43, 'dilo'],
  ['maintenance', 'Maintenance bay', 78, 34, 'maintenance', true],
  ['service', 'East service road', 74, 61, 'lodging'],
  ['west', 'West checkpoint', 31, 77, 'west'],
  ['east', 'East checkpoint', 65, 78, 'east'],
  ['power', 'Power station', 49, 56, 'power'],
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
  { name: 'Holiday cover', levels: { raptor: 3, dilophosaurus: 1, carnotaurus: 0, rex: 1 } },
  { name: 'Open circuits', levels: { raptor: 5, dilophosaurus: 4, carnotaurus: 0, rex: 3 } },
  { name: 'Perimeter walk', levels: { raptor: 7, dilophosaurus: 6, carnotaurus: 3, rex: 5 } },
  { name: 'Dead channel', levels: { raptor: 9, dilophosaurus: 8, carnotaurus: 5, rex: 7 } },
  { name: 'Last relief', levels: { raptor: 12, dilophosaurus: 10, carnotaurus: 8, rex: 10 } },
];

export const calls = [
  'South Outpost? It is Marisol, at the visitor center. Sorry. I thought someone had already called. The last Explorer got back an hour ago. Your sheet should have two animals down as unaccounted for. Leave those lines blank until you hear from me. Was that you on the other line?',
  'Marisol here. The veterinarian left a correction for last night’s count. The rex was not in the feeding shed when they locked up. They found the hook in the west lane this morning. It still had the chain attached. I am waiting on a signature from Animal Control.',
  'The freight crew called about the east tunnel. They shut the inner hatch at dusk and heard the same hatch open just after they got back to the truck. They are telling me everyone signed out. I am looking at the sheet. There is one blank line.',
  'South outpost. I have sound from Maintenance but the picture went out at ten forty. There is a report that the bay is empty. Someone left a microphone open in there. I thought it was picking up the rain until it stopped whenever I spoke.',
  'It is Marisol. The helicopter is coming in from the north. First light, if this rain holds. I crossed the park office off the manifest. There is nobody in the building. If they call you back on this frequency, let them keep calling.',
];

export const difficulties = {
  low: { label: 'Low', hint: 'Reduced animal activity', level: -2, window: 10, drain: .88 },
  standard: { label: 'Standard', hint: 'Balanced patrols', level: 0, window: 8, drain: 1 },
  severe: { label: 'Severe', hint: 'Aggressive predators', level: 2, window: 6.8, drain: 1.08 },
  critical: { label: 'Critical', hint: 'Shorter warning windows', level: 4, window: 5.9, drain: 1.09 },
};

export const scenarios = {
  calm: 'Normal operations', thunder: 'Tropical thunderstorm', grid: 'Grid failure',
  generator: 'Emergency generator', raptor: 'Raptor breakout', dilo: 'Dilophosaurus interference',
  rex: 'T. rex breakout', approach: 'Carnotaurus investigation', entrance: 'West entrance encounter',
  charge: 'T. rex charge', blackout: 'Auxiliary blackout', lockdown: 'Emergency lockdown',
  attack: 'Dinosaur attack', rescue: 'Helicopter evacuation', opening: 'Park grand opening', holiday: 'Winter operations',
};

const patrols = {
  raptor: { home: 'pen', pose: .50, interval: 6.3, side: 'west', route: {
    pen: ['visitor'], visitor: ['tour', 'tour', 'power'], power: ['tour'], tour: ['west', 'west', 'visitor'],
  } },
  dilophosaurus: { home: 'pen', pose: .78, interval: 7.4, side: 'east', route: {
    pen: ['visitor'], visitor: ['dilo'], dilo: ['service', 'maintenance'], maintenance: ['service'], service: ['east', 'east', 'dilo'],
  } },
  carnotaurus: { home: 'pen', pose: .17, interval: 8.1, side: 'east', route: {
    pen: ['carno'], carno: ['maintenance'], maintenance: ['service'], service: ['east'],
  } },
  rex: { home: 'rex', pose: .24, interval: 5.7, side: 'west' },
};
const stepSize = .1;
const chargeRoute = ['rex', 'tour', 'west'];
const rexPoses = [.24, .68, .79, .92];
export const attackBeat = { impact: .16, static: .92, end: 2.05 };

export function nightShift({ minutes = 6, difficulty = 'standard', intro = true, free = false, night = 1, seed = Date.now() } = {}) {
  night = free ? 5 : clamp(Math.floor(night) || 1, 1, nights.length);
  const rules = difficulties[difficulty] || difficulties.standard;
  const assignment = nights[night - 1];
  const duration = ([6, 12, 18, 24].includes(minutes) ? minutes : 6) * 60;
  let randomState = (Number(seed) + night * 2654435761) >>> 0;
  function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  }
  const range = (min, max) => min + random() * (max - min);
  const sample = list => list[Math.floor(random() * list.length)];
  const tempo = Math.sqrt(duration / 360);
  const exits = { west: { shutter: false, light: false }, east: { shutter: false, light: false } };
  const doors = { west: null, east: null };
  const animals = Object.fromEntries(Object.entries(patrols).map(([species, patrol]) => [species, {
    species, node: patrol.home, pose: patrol.pose, next: patrol.interval * tempo, state: 'contained', level: 0,
  }]));
  const events = [];
  let time = 0, elapsed = 0, accumulator = 0, power = 100, phase = (night === 1 && intro) || free ? 'normal' : 'survival';
  let phaseAt = 0, camera = 'pen', monitor = false, interference = 0, encounter, outage, cause = null;
  let storm = false, script = null, ended = false, caption = '', captionUntil = 0;
  let rexStage = 0, rexCheckedUntil = 0, observingSince = 0, charges = 0, jamsUntil = 0, threatCooldown = 0, rolled = 0;
  let nextWeather = range(33, 68), attackSide, attackSignal = 0;
  const progress = () => free ? Math.min(.99, (time - phaseAt) / 250) : elapsed / duration;

  function emit(type, details = {}) {
    events.push({ type, at: time, ...details });
    if (details.caption) {
      caption = details.caption;
      captionUntil = time + (details.captionFor || 4);
    }
  }
  function setPhase(value) {
    phase = value;
    phaseAt = time;
    emit(value);
  }
  function clearControls() {
    monitor = false;
    for (const side of Object.values(exits)) side.light = side.shutter = false;
  }
  function resetPatrolClocks() {
    for (const animal of Object.values(animals)) animal.next = time + patrols[animal.species].interval * tempo;
  }
  function beginGrid() {
    clearControls();
    setPhase('grid');
    emit('fault', { caption: '[The main grid drops out.]' });
  }
  function startEmergency() {
    power = 100;
    setPhase('survival');
    resetPatrolClocks();
    emit('dispatch', { caption: 'AIR SUPPORT  •  Hold until dawn.', captionFor: 6 });
  }
  function beginRescue() {
    elapsed = duration;
    encounter = doors.west = doors.east = outage = null;
    clearControls();
    setPhase('rescue');
    if (free || night === nights.length) emit('arrival', { caption: 'AIR SUPPORT  •  Stay where you are.', captionFor: 6 });
    else emit('morning');
  }
  function attack(species, side) {
    cause = species;
    attackSide = side;
    attackSignal = 0;
    clearControls();
    encounter = doors.west = doors.east = outage = null;
    setPhase('attack');
    emit('strike-start', { species, side });
  }
  function move(animal, node, pose = range(.19, .81)) {
    if (monitor && [node, animal.node].includes(camera)) interference = Math.max(interference, time + range(.23, .39));
    animal.node = node;
    animal.pose = pose;
  }
  function enterDoor(animal, side, window = rules.window, charge = false) {
    if (doors[side] || encounter) return false;
    animal.state = charge ? 'charging' : 'at_entrance';
    if (charge) move(animal, chargeRoute[1]);
    else if (animal.node !== side) move(animal, side);
    doors[side] = { species: animal.species, side, charge, arrived: time, until: time + window, blockedAt: null };
    if (charge) emit('charge', { side, duration: window });
    else if (animal.species === 'dilophosaurus') emit('door', { species: animal.species, side });
    return true;
  }
  function advanceDoor(door, side) {
    const entry = exits[side];
    if (door.breachAt !== undefined) {
      if ((!monitor && time > door.breachAt + .5) || time > door.breachAt + 3.7) attack(door.species, side);
      return;
    }
    if (door.charge) {
      const animal = animals[door.species];
      const fraction = clamp((time - door.arrived) / (door.until - door.arrived));
      const room = chargeRoute[fraction < .52 ? 1 : 2];
      if (animal.node !== room) move(animal, room);
    }
    if (entry.shutter && door.blockedAt === null && (!door.charge || time >= door.until)) {
      door.blockedAt = time;
      emit('strike', { species: door.species, side });
      if (door.charge && !free) power = Math.max(0, power - Math.min(4.9, 1.5 + charges++ * .85));
    }
    if (!entry.shutter && !door.charge) door.blockedAt = null;
    if (door.blockedAt !== null) {
      if (time > door.blockedAt + (door.charge ? 1.25 : side === 'west' ? 3.8 : 5.3)) retreatDoor(door);
    } else if (!entry.shutter && time >= door.until) {
      if (free) retreatDoor(door);
      else if (monitor && !door.charge) {
        door.breachAt = time;
        emit('office-breath', { side });
      }
      else attack(door.species, side);
    }
  }
  function retreatDoor(door) {
    const animal = animals[door.species];
    doors[door.side] = null;
    if (door.charge) {
      animal.state = 'retreating';
      animal.next = time + 2.5;
      rexStage = 0;
      return;
    }
    move(animal, door.side === 'west' ? 'tour' : 'service');
    animal.state = 'roaming';
    animal.next = time + patrols[animal.species].interval * tempo * 2;
  }

  function startInvestigation() {
    const animal = animals.carnotaurus;
    animal.state = 'investigating';
    if (animal.node !== 'east') move(animal, 'east');
    encounter = { kind: 'investigation', species: animal.species, stage: 'approach', cut: time + 5.9, nextStep: time, footsteps: 0 };
  }
  function retreatInvestigator() {
    const animal = animals.carnotaurus;
    move(animal, 'service');
    animal.state = 'roaming';
    animal.next = time + patrols.carnotaurus.interval * tempo * 4;
    encounter = null;
    threatCooldown = time + 7;
    emit('recede', { side: 'east' });
  }
  function advanceInvestigation(dt) {
    if (encounter.stage === 'approach') {
      if (encounter.footsteps < 3 && time >= encounter.nextStep) {
        emit('footstep', { side: 'east', strength: .48 + encounter.footsteps++ * .21 });
        encounter.nextStep = time + 2;
      }
      if (time >= encounter.cut) {
        encounter.stage = 'investigation';
        encounter.start = time;
        encounter.grace = time + 3.6;
        encounter.cut = time + range(9, 13);
        encounter.noise = 0;
        emit('breath', { side: 'east' });
      }
      return;
    }
    if (time > encounter.grace) {
      const active = monitor || exits.west.light || exits.east.light;
      encounter.noise = clamp(encounter.noise + dt * (active ? 1 : -.4), 0, 4);
      if (encounter.noise > 2.1) {
        if (free) retreatInvestigator();
        else attack(encounter.species, 'east');
        return;
      }
    }
    if (time >= encounter.cut) retreatInvestigator();
  }

  function runPath(animal, { route, side }) {
    const heavy = animal.species === 'carnotaurus';
    if (heavy && monitor && camera === animal.node && time >= interference) return;
    if (animal.node === side) {
      if (heavy) {
        if (!doors.east && !doors.west && time > threatCooldown && (free || duration - elapsed > 18)) startInvestigation();
      } else enterDoor(animal, side, rules.window + (side === 'west' ? 0 : .9));
      return;
    }
    const next = sample(route[animal.node]);
    move(animal, next);
    animal.state = 'roaming';
    if (heavy && next === 'east') emit('footstep', { side, strength: .29 });
    if (animal.species === 'dilophosaurus' && next === 'service' && random() < .20) jamsUntil = time + range(2, 5);
  }
  function roam() {
    if (monitor && time >= observingSince && time >= interference && camera !== 'maintenance') {
      rexCheckedUntil = Math.max(rexCheckedUntil, time + (camera === 'rex' ? 12 : 5.4));
    }
    const lateShift = Math.min(2, Math.floor(progress() * 3));
    for (const animal of Object.values(animals)) {
      const { species } = animal;
      const patrol = patrols[species];
      if (animal.state === 'retreating' && time >= animal.next) {
        const previous = chargeRoute[chargeRoute.indexOf(animal.node) - 1];
        move(animal, previous, patrol.pose);
        animal.next = time + (previous === 'rex' ? patrol.interval * tempo * 2 : 2.5);
        if (previous === 'rex') animal.state = 'contained';
      }
      if (animal.state !== 'contained' && animal.state !== 'roaming') continue;
      const base = assignment.levels[species];
      animal.level = script ? (species === (script === 'dilo' ? 'dilophosaurus' : script) ? 20 : 0)
        : base ? clamp(base + rules.level + lateShift * 2, 1, 20) : 0;
      if (time < animal.next) continue;
      animal.next += patrol.interval * tempo;
      if (Math.floor(random() * 20) + 1 > animal.level) continue;
      if (species !== 'rex') {
        runPath(animal, patrol);
      } else if (time >= rexCheckedUntil) {
        if (rexStage < rexPoses.length - 1) move(animal, 'rex', rexPoses[++rexStage]);
        else if (time > threatCooldown) enterDoor(animal, 'west', Math.max(4.9, 7.2 - night * .32), true);
      }
    }
  }

  function beginBlackout() {
    const closest = [doors.west, doors.east].filter(Boolean);
    const active = Object.values(animals).filter(animal => animal.state !== 'contained');
    const visitor = closest.length ? sample(closest) : sample(active.length ? active : [animals.raptor, animals.dilophosaurus]);
    const side = visitor.side || (['raptor', 'rex'].includes(visitor.species) ? 'west' : 'east');
    power = 0;
    clearControls();
    encounter = doors.west = doors.east = null;
    const delay = range(3.6, 8.2);
    outage = { stage: 'quiet', species: visitor.species, side, at: time + delay, length: range(10.8, 19.5), start: 0 };
    caption = '';
    setPhase('blackout');
    emit('dead-power');
  }
  function advanceBlackout() {
    if (time < outage.at) return;
    if (outage.stage === 'quiet') {
      outage.stage = 'eyes';
      outage.start = time;
      outage.at = time + outage.length;
      emit('music-box', { side: outage.side, species: outage.species });
    } else if (outage.stage === 'eyes') {
      outage.stage = 'silence';
      outage.at = time + range(2.1, 5.0);
      emit('music-cut');
    } else {
      attack(outage.species, outage.side);
    }
  }
  function drain() {
    const lights = Object.values(exits).filter(side => side.light).length;
    const shutters = Object.values(exits).filter(side => side.shutter).length;
    return (4.2 + 4.4 * Number(monitor) + 8.2 * shutters + 6 * lights) * rules.drain * (1 + .023 * (night - 1)) * 720 / duration;
  }

  function tick(dt) {
    time += dt;
    const age = time - phaseAt;
    if (phase === 'normal' && age >= (free ? 45 : 25) && !script) {
      beginGrid();
      return;
    }
    if (phase === 'grid' && age >= 3.6) startEmergency();
    if (phase === 'rescue' || phase === 'attack') {
      if (phase === 'attack' && attackSignal === 0 && age >= attackBeat.impact) {
        attackSignal = 1;
        emit('impact', { species: cause, side: attackSide });
      }
      if (phase === 'attack' && attackSignal === 1 && age >= attackBeat.static) {
        attackSignal = 2;
        emit('signal-lost');
      }
      if (age >= (phase === 'attack' ? attackBeat.end : night === nights.length ? 10 : 4.2)) {
        ended = true;
        emit(phase === 'rescue' ? 'won' : 'lost', { species: cause, night });
      }
      return;
    }
    if (phase === 'normal' || phase === 'survival') {
      if (time >= nextWeather && !encounter && !doors.west && !doors.east) {
        nextWeather = time + range(43, 78);
        emit('thunder', { strength: range(.18, .43) });
      }
    }
    if (phase !== 'survival' && phase !== 'blackout') return;
    if (!free) {
      elapsed = Math.min(duration, elapsed + dt);
      if (duration - elapsed < .0001) { beginRescue(); return; }
      if (phase === 'survival') {
        power = Math.max(0, power - drain() * dt / 60);
        if (power === 0) beginBlackout();
      }
    }
    if (phase === 'blackout') { advanceBlackout(); return; }
    for (const [side, door] of Object.entries(doors)) {
      if (door) advanceDoor(door, side);
      if (phase !== 'survival') return;
    }
    if (encounter) advanceInvestigation(dt);
    if (phase === 'survival') roam();
  }

  function advance(seconds) {
    if (ended || !Number.isFinite(seconds) || seconds <= 0) return;
    accumulator += seconds;
    const steps = Math.floor((accumulator + 1e-9) / stepSize);
    accumulator -= steps * stepSize;
    for (let index = 0; index < steps && !ended; index++) tick(stepSize);
  }
  function interact(type, key, value) {
    if (ended || !['normal', 'survival'].includes(phase)) return false;
    if (type === 'view' && monitor && cameras.some(item => item.id === key) && key !== camera) {
      camera = key;
      interference = time + .26;
      observingSince = time + .40;
      emit('switch');
      return true;
    }
    if (type === 'monitor') {
      monitor = !monitor;
      exits.west.light = exits.east.light = false;
      if (monitor) {
        interference = time + .28;
        observingSince = time + .45;
      }
      emit('monitor', { on: monitor });
      return true;
    }
    if (!Object.hasOwn(exits, key) || monitor) return false;
    const entry = exits[key];
    if (type === 'light' && entry.light !== value) {
      entry.light = value;
      if (value) exits[key === 'west' ? 'east' : 'west'].light = false;
      emit('light', { side: key, on: value });
      return true;
    }
    if (type !== 'shutter') return false;
    if (doors[key]?.breachAt !== undefined) {
      emit('jammed', { side: key });
      return true;
    }
    entry.shutter = !entry.shutter;
    if (encounter?.stage === 'investigation' && time >= encounter.grace) encounter.noise += 1.08;
    emit('shutter', { side: key, on: entry.shutter });
    return true;
  }

  function trigger(key) {
    if (!free || !Object.hasOwn(scenarios, key)) return false;
    ended = false;
    cause = null;
    encounter = doors.west = doors.east = outage = null;
    clearControls();
    for (const animal of Object.values(animals)) {
      const patrol = patrols[animal.species];
      Object.assign(animal, { node: patrol.home, pose: patrol.pose, state: 'contained', level: 0 });
    }
    resetPatrolClocks();
    rexStage = rexCheckedUntil = observingSince = jamsUntil = interference = threatCooldown = 0;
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
      move(animal, key === 'dilo' ? 'service' : patrols[species].home, patrols[species].pose);
      emit('call', { species });
      if (key === 'dilo') {
        monitor = true;
        camera = 'service';
        jamsUntil = time + 9;
        emit('jam');
      }
    }
    if (key === 'approach') startInvestigation();
    if (key === 'entrance') enterDoor(animals.raptor, 'west', 18);
    if (key === 'charge') enterDoor(animals.rex, 'west', 6.5, true);
    if (key === 'lockdown') { exits.west.shutter = exits.east.shutter = true; emit('lockdown'); }
    if (key === 'attack') {
      const species = ['raptor', 'dilophosaurus', 'carnotaurus', 'rex'][rolled++ % 4];
      attack(species, patrols[species].side);
    }
    if (key === 'rescue') beginRescue();
    if (key === 'opening') emit('opening');
    if (key === 'holiday') emit('holiday');
    return true;
  }

  if (intro && !free) emit('call-start', { night });
  return {
    advance, interact, trigger,
    drainEvents: () => events.splice(0),
    snapshot() {
      const charge = doors.west?.charge && doors.west.blockedAt === null ? doors.west : null;
      return { phase, phaseAge: time - phaseAt, elapsed, duration, time, power, monitor, camera, night,
        interference: interference > time, animals, exits, doors, block: camera === 'service' && jamsUntil > time ? 'obscured' : null,
        chargeProgress: charge ? clamp((time - charge.arrived) / (charge.until - charge.arrived)) : null,
        encounter, outage, free, ended, cause, attackSide, attackSignal, script, storm, caption: captionUntil > time ? caption : '' };
    },
  };
}
