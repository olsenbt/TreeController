export const crystals = {
  blue: ['Blue', '3079ff', 'Steady blue pulses'], green: ['Green', '2bff70', 'Rolling green waves'],
  red: ['Red', 'ff2035', 'Volatile crimson currents'], purple: ['Purple', 'ad47ff', 'Violet and magenta currents'],
  yellow: ['Yellow', 'ffd22c', 'Golden ripples'], white: ['White', 'deefff', 'Silver-white shimmer'],
  cyan: ['Cyan', '34faf4', 'Flowing turquoise'], orange: ['Orange', 'ff7125', 'Warm plasma'],
  black: ['Black', '1f2535', 'Dark core with white edges'],
};
export const blades = { single: 'Single blade', double: 'Double-bladed', crossguard: 'Crossguard', dual: 'Dual wield' };
export const defaultSaber = { crystal: 'blue', secondary: 'cyan', blade: 'single', parts: [0, 0, 0, 0, 0] };
export const abilities = {
  push: ['Force Push', 1.25, 'Expanding blue shockwave'], pull: ['Force Pull', 1.45, 'Inward spiral'],
  lightning: ['Force Lightning', 1.45, 'Branching violet arcs'], heal: ['Force Heal', 2, 'Green and gold energy'],
  stasis: ['Force Stasis', 1.8, 'Holds the tree in place'], choke: ['Force Choke', 1.7, 'Constricting red ring'],
  repulse: ['Force Repulse', 1.5, 'Double radial burst'], meditation: ['Meditation', 5, 'Slow blue waves'],
};
export const sequences = {
  bleed: ['Bleed crystal', 3.2], purify: ['Purify crystal', 3.2], order66: ['Order 66', 6],
  sunset: ['Binary Sunset', 10], highground: ['The High Ground', 8], deathstar: ['Death Star', 4],
  hyperspace: ['Hyperspace', 6], lifeday: ['Life Day', 10],
};

const clamp = value => Math.max(0, Math.min(1, value));
const wave = phase => .5 + .5 * Math.sin(phase);
const ridge = (distance, width) => clamp(1 - Math.abs(distance) / width) ** 2;
const rgb = hex => [0, 2, 4].map(index => Number.parseInt(hex.slice(index, index + 2), 16));
const colors = Object.fromEntries(Object.entries(crystals).map(([key, [, hex]]) => [key, rgb(hex)]));
const white = [245, 250, 255], gold = [255, 159, 41], magenta = [255, 61, 171];
const mix = (color, other, level) => color.map((value, i) => value + (other[i] - value) * level);

export function validSaber(value) {
  return value && Object.hasOwn(crystals, value.crystal) && Object.hasOwn(crystals, value.secondary) &&
    Object.hasOwn(blades, value.blade) && Array.isArray(value.parts) && value.parts.length === 5 &&
    value.parts.every(part => Number.isInteger(part) && part >= 0 && part <= 3);
}

export function newSaber(config = defaultSaber) {
  return { config, active: false, changed: null, upright: 0 };
}

function current(crystal, phase, y, time, grain) {
  switch (crystal) {
    case 'green': return wave(phase + 10 * y - 3 * time + Math.sin(2 * phase + time));
    case 'red': return wave(2 * phase + 15 * y - 5 * time + 1.6 * Math.sin(grain + 9 * time));
    case 'purple': return Math.max(wave(phase + 11 * y - 3 * time), wave(-phase + 8 * y - 2 * time) ** 3);
    case 'yellow': return wave(18 * y - 4 * time + Math.cos(phase)) ** 3;
    case 'white': return .44 + .56 * wave(grain + 4 * time + 5 * y) ** 8;
    case 'cyan': return wave(3 * phase - 14 * y + 2 * time);
    case 'orange': return wave(2 * phase + 9 * y - 5 * time + 1.4 * Math.sin(7 * y + 4 * time));
    case 'black': return wave(2 * phase + 11 * y - 2 * time) ** 9;
    default: return .28 + .72 * wave(7 * y - 2 * time);
  }
}

function saberLight(saber, { x, z, height: y, phase, id }, time) {
  const { crystal, secondary, blade, parts } = saber.config;
  const [emitter, sleeve, switchStyle, grip, pommel] = parts;
  const t = time * (1 + .11 * grip);
  const flow = current(crystal, phase + .5 * sleeve, y, t, id * 2.39996);
  let color = colors[crystal];
  if (crystal === 'purple') color = mix(color, magenta, .66 * wave(2 * phase - 3 * y + t));
  if (blade === 'dual') color = mix(color, colors[secondary], wave(phase + 11 * y - 3 * t) ** 2);
  const base = .025 + .068 * wave(2.4 * time) ** 2 + .035 * flow;
  const age = saber.changed === null ? Infinity : Math.max(0, time - saber.changed);
  if (!saber.active && age > .8) return color.map(value => value * base);

  const rise = clamp(age / (.70 + .09 * switchStyle));
  const progress = saber.active ? rise : 1 - clamp(age / .8);
  const height = blade === 'double' ? Math.abs(y - .5) * 2 : y;
  let front = ridge(height - progress, .17) * (saber.active ? 1 - rise ** 5 : .74);
  const helix = (9 + 1.1 * sleeve) * y - (2.5 + .5 * grip) * time;
  const width = .12 + .022 * emitter;
  let near = Math.hypot(x, z);
  if (blade === 'dual') {
    near = Math.min(Math.hypot(x - .18 * Math.cos(helix), z + .18 * Math.sin(helix)),
      Math.hypot(x + .18 * Math.cos(helix), z - .18 * Math.sin(helix)));
  }
  if (blade === 'crossguard') {
    const vent = ridge(y - .26, .15) * ridge(z, .20) * clamp(Math.abs(x) * 6);
    near = Math.min(near, width * (1 - vent));
    front = Math.max(front, vent * ridge(progress - .30, .17));
  }
  const lit = clamp((progress - height) * 9 + .23);
  const core = crystal === 'black' ? Math.max(ridge(near - width, .12) * .58, flow * .50)
    : ridge(near, width) * (.26 + .06 * pommel);
  const lift = clamp(saber.upright - time) * wave(y * 15 - 5 * time) ** 4;
  const plasma = blade === 'double' ? Math.max(flow * .7, wave(2 * phase + (y > .5 ? 1 : -1) * (12 * y - 3.8 * t)) ** 4) : flow;
  const power = lit * (.27 + .47 * plasma + .12 * wave(phase + helix) ** 3 + .14 * lift);
  const warm = saber.active ? ridge(progress - .12, .14) * ridge(y, .24) : 0;
  return mix(color, white, clamp(core * lit + .86 * front + .36 * warm))
    .map(value => value * Math.max(base, power * (saber.active ? 1 : progress), .78 * front, .52 * warm));
}

function overlay(event, { x, height: y, z, phase, id }, age) {
  const { kind } = event;
  const r = Math.hypot(x, z);
  const d = Math.hypot(x, y - .48, z);
  const grain = id * 2.39996;
  switch (kind) {
    case 'push': return [ridge(d - 1.13 * age, .19), [80, 180, 255], .6];
    case 'pull': return [ridge(d - (.82 - .62 * age), .24) * (.35 + .65 * wave(3 * phase + 11 * d + 10 * age) ** 3), [162, 109, 255], .45];
    case 'lightning': return [ridge(Math.sin(3 * phase - 12 * y + 2 * Math.sin(8 * y + 4 * age) + 8 * age), .63) * ridge(y - (.95 - .55 * age), .57), [121, 105, 255], .86];
    case 'heal': return [ridge(y - .66 * age, .39), mix([49, 255, 140], gold, wave(phase + 7 * y)), .4];
    case 'choke': return [ridge(d - (.65 - .25 * age), .16), colors.red, .18];
    case 'repulse': return [Math.max(ridge(d - 1.45 * age, .24), .65 * ridge(d - (age - .24) * 1.18, .18)), [156, 221, 255], .9];
    case 'meditation': return [(.25 + .60 * wave(y * 9 - 3 * age)) * clamp(age * 2), [62, 154, 255], .46];
    case 'bleed':
    case 'purify': {
      const edge = y - age / 2.45 + .16 * Math.sin(phase * 3 + 11 * y);
      return [.32 * clamp(-edge * 6) + .62 * ridge(edge, .21), kind === 'bleed' ? colors.red : colors.white, .71 * ridge(edge, .14)];
    }
    case 'order66': {
      const edge = y - age / 4.5 + .15 * wave(4 * phase - age);
      return [.3 + .45 * ridge(edge, .22), edge < 0 ? colors.red : Math.sin(phase) > 0 ? colors.blue : colors.green, .32];
    }
    case 'sunset': {
      const sun = Math.max(ridge(Math.hypot(x + .24, y - .34), .14), ridge(Math.hypot(x - .21, y - .45), .12));
      return [.24 + .67 * sun, mix([226, 45, 68], [255, 177, 56], clamp(1 - y + sun)), .55 * sun];
    }
    case 'highground': return [clamp((y - .46) * 7) * (.32 + .56 * ridge(y - .56, .23 + .08 * wave(age))), colors.blue, .48];
    case 'deathstar': {
      const spoke = ridge(Math.sin(phase * 3 + y * 5), .47) * ridge(y - .63, .45) * ridge(r - (.60 - age * .42), .28);
      const beam = age >= 1.55 ? ridge(y - .63, .13) * ridge(z, .19) * ridge(x - (age - 1.55) * .7, .34) : 0;
      return [Math.max(spoke, beam), colors.green, Math.max(.30 * spoke, .93 * beam)];
    }
    case 'hyperspace': {
      const edge = (grain * 13 + y - .16 * age ** 2) % 1;
      const star = ridge((edge + 1) % 1 - .5, .09 + .018 * age);
      return [.08 + .92 * star, colors.blue, .9 * star];
    }
    case 'lifeday': {
      const index = Math.floor(((y * 9 + phase / Math.PI + age * .48) % 3 + 3) % 3);
      return [.26 + .48 * wave(14 * y + phase - age) ** 3, [colors.red, colors.green, gold][index], .28];
    }
    case 'clash': {
      const ring = ridge(Math.hypot(x - event.impact, y - .51, z) - age * 1.37, .17);
      return [ring, gold, .85 * ring];
    }
    default: {
      const { strength, direction, slot, duel } = event;
      const origin = duel ? (slot ? .32 : -.32) : 0;
      if (kind === 'block') return [.68 * ridge(x - origin, .19) * clamp(1 - age / .72), white, .58];
      const width = .13 + .15 * strength;
      const inward = (x - origin) * (slot ? -1 : 1);
      let distance = duel ? Math.hypot(x - origin, y - .51, z) + .05 : d;
      if (kind === 'horizontal') distance = (duel ? inward + .05 : x * direction + .58) + .15 * (y - .51) - .13 * z;
      if (kind === 'vertical') distance = duel ? inward + .05 + direction * .76 * (y - .51) : (direction > 0 ? y : 1 - y) + .26 * x + .06;
      const gap = distance - age * (1.05 + .65 * strength);
      const hot = ridge(gap, width);
      return [Math.max(hot, ridge(gap + .11, width + .16) * (.42 + .44 * strength)), colors[event.crystal], hot * (.66 + .33 * strength)];
    }
  }
}

export function addPreviewClash(events, strike) {
  const other = events.filter(event => event.duel && event.slot !== strike.slot && !event.matched &&
    ['horizontal', 'vertical', 'thrust', 'block'].includes(event.kind) && strike.time - event.time < .58 &&
    (strike.kind !== 'block' || event.kind !== 'block')).at(-1);
  if (!other) return;
  const block = [strike, other].find(event => event.kind === 'block');
  const [left, right] = strike.slot === 0 ? [strike, other] : [other, strike];
  const [leftSpeed, rightSpeed] = [left, right].map(event => 1.05 + .65 * event.strength);
  const leftHead = -.37 + (strike.time - left.time) * leftSpeed;
  const rightHead = .37 - (strike.time - right.time) * rightSpeed;
  const delay = block ? .075 : Math.max(0, (rightHead - leftHead) / (leftSpeed + rightSpeed));
  const impact = block ? (block.slot ? .27 : -.27) : Math.min(.33, Math.max(-.33, leftHead + delay * leftSpeed));
  strike.matched = other.matched = true;
  events.push({ ...strike, kind: 'clash', impact, time: strike.time + delay });
}

export function makeSaberPreview(state) {
  let tick, revision, prepared;
  return (point, elapsed) => {
    if (elapsed !== tick || revision !== state.revision) {
      tick = elapsed;
      revision = state.revision;
      const now = performance.now() / 1000;
      const freeze = state.events.filter(event => event.kind === 'stasis' && now - event.time < event.limit).at(-1);
      const time = freeze?.time ?? now;
      state.events = state.events.filter(event => time - event.time < event.limit);
      prepared = { time, events: state.events.filter(event => event.kind !== 'stasis' && event.time <= time) };
    }
    const { time, events } = prepared;
    let light = saberLight(state.sabers[state.duel ? 0 : state.slot], point, time);
    if (state.duel) {
      const right = saberLight(state.sabers[1], point, time);
      light = mix(light, right, clamp(.5 + point.x * 3));
    }
    for (const event of events) {
      const age = time - event.time;
      const [power, color, core] = overlay(event, point, age);
      const scene = Object.hasOwn(sequences, event.kind);
      const transparency = scene ? Math.min(1, age * 3, (event.limit - age) * 1.65) : 0;
      const opacity = power * (scene ? transparency : clamp((event.limit - age) * (Object.hasOwn(abilities, event.kind) ? 2 : .8)));
      light = light.map((value, channel) => Math.min(255, value * (1 - .86 * transparency) + (color[channel] + (white[channel] - color[channel]) * core) * opacity));
    }
    return light.map(value => value * .28);
  };
}

const gallery = newSaber();
gallery.active = true;
export const gatheringEffect = {
  script: 'advent_gathering', name: 'The Gathering', kind: 'spatial', colors: ['3079ff', '34faf4'],
  requiresUpdatedPi: true,
  preview: (point, elapsed) => saberLight(gallery, point, elapsed).map(value => value * .28),
};
