import { crystals, defaultSaber } from './gathering-design.js';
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

export function newSaber(config = defaultSaber) {
  return { config, active: false, changed: null, upright: 0, orientation: 0, ceremony: false, fitted: 0 };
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
    case 'magenta': return .64 * wave(4 * phase - 9 * y + 3 * time) + .36 * wave(7 * y + 1.3 * Math.sin(time * 3));
    case 'black': return wave(2 * phase + 11 * y - 2 * time) ** 9;
    default: return .28 + .72 * wave(7 * y - 2 * time);
  }
}

function saberLight(saber, { x, z, height: y, phase, id }, time, display) {
  const { crystal, secondary, blade, parts, family, settings, secondarySettings, signature } = saber.config;
  const [emitter, sleeve, switchStyle, grip, pommel, coreType] = parts;
  const t = time * (1 + .11 * grip) * (display ? .35 + display.speed * 1.65 : 1);
  phase += saber.orientation + .22 * (1.4 - settings.stability) * Math.sin(x * 12 - z * 5 + y * 6 - t);
  let flow = current(crystal, phase + .5 * sleeve, y, t, id * 2.39996);
  if (family === 1) flow *= .66 + .34 * wave(phase * 3 + 10 * y - t * 4.6);
  if (family === 2) flow = .55 * flow + .45 * wave(3 * phase + 4 * y - t * 1.45);
  if (family === 3) flow = Math.max(flow * .78, wave(6 * phase + 13 * y - 2 * t) ** 6);
  if (family === 4) flow = Math.max(flow * .79, wave(14 * y - 6 * t + phase) ** 8);
  if (coreType === 1 || coreType === 4) flow *= 1 - .18 * (1 - settings.stability) * wave(12 * y + phase * 4 - t * 8);
  let color = colors[crystal];
  if (crystal === 'purple') color = mix(color, magenta, .66 * wave(2 * phase - 3 * y + t));
  if (signature === 'mace') color = mix(color, white, .56 * wave(phase + 11 * y - t) ** 6);
  if (signature === 'vader') flow *= .44 + .50 * wave(2 * t - y * 4);
  if (signature === 'sidious') color = mix(color, colors.purple, wave(5 * phase - 14 * y + 9 * t) ** 6);
  if (crystal !== 'black') color = mix(color, white, .22 * settings.tint);
  if (blade === 'dual') {
    const strand = wave(phase + 11 * y - 3 * t);
    color = mix(color, mix(colors[secondary], white, .22 * secondarySettings.tint), strand ** (1.8 - secondarySettings.width));
    flow = Math.max(flow * (.82 - .20 * strand), strand * (.28 + .46 * secondarySettings.intensity));
  }
  if (blade === 'double' && y < .5) color = mix(color, colors[secondary], clamp((.5 - y) * 11));
  if (display?.style === 'resonance') flow = wave(Math.hypot(x, y - .48, z) * 17 - t * 2.1) ** 3;
  if (display?.style === 'meditation') flow = .25 + .62 * wave(y * 6 - t * 1.7);
  if (display?.style === 'guardian') flow = wave(phase * 3 - y * 10 - t * 2) ** 6;
  if (display?.style === 'unstable') flow = .68 * flow + .32 * wave(15 * y + phase * 3 + Math.sin(t * 4) * 2);
  if (display?.style === 'duality') color = mix(color, colors[secondary], wave(phase + 10 * y - t * 1.6));
  if (display?.style === 'showcase') flow = Math.max(flow * .76, .78 * ridge(y - t % (19 - 12 * display.frequency) * 1.14, .18));
  if (display) flow = .18 * display.stability + flow * (1 - .25 * display.stability);
  const base = .047 + .090 * wave(2.4 * time) ** 2 + .041 * flow + .014 * saber.fitted;
  const age = saber.changed === null ? Infinity : Math.max(0, time - saber.changed);
  if (!saber.active && age > .8) return color.map(value => value * base);
  if (saber.active && saber.ceremony && age < 3.5) {
    const charge = age < 1 ? base * .8 * (1 - age) : Math.min(.9, .38 * (age - 1)) * ridge(Math.hypot(x, y - .48, z), .32 + .15 * wave(5 * age));
    return mix(color, white, clamp((age - 2.4) * charge)).map(value => value * charge * (.48 + .52 * wave(age * 10)));
  }
  const rise = clamp((saber.active && saber.ceremony ? age - 3.5 : age) / (.53 + .068 * switchStyle));
  const progress = saber.active ? rise : 1 - clamp(age / .8);
  const height = (blade === 'double' ? Math.abs(y - .5) * 2 : y) * ((blade === 'shoto' ? 1.3 : 1.1) - .33 * settings.length);
  let front = ridge(height - progress, .17) * (saber.active ? 1 - rise ** 5 : .74);
  const helix = (9 + 1.1 * sleeve) * y - (2.5 + .5 * grip) * time;
  const width = (.11 + .018 * emitter + .11 * settings.width) * (blade === 'shoto' ? .74 : 1);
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
  const lit = saber.active && progress === 1 ? 1 : clamp((progress - height) * 9 + .23);
  const core = crystal === 'black' ? Math.max(ridge(near - width, .12) * .58, flow * .50)
    : ridge(near, width) * (.26 + .06 * pommel);
  const lift = clamp(saber.upright - time) * wave(y * 15 - 5 * time) ** 4;
  const plasma = blade === 'double' ? Math.max(flow * .7, wave(2 * phase + (y > .5 ? 1 : -1) * (12 * y - 3.8 * t)) ** 4) : flow;
  const filament = wave(phase * 2 - y * 18 + t * 2.4) ** 9;
  const power = lit * (.22 + .54 * plasma + .13 * wave(phase + helix) ** 3 + .14 * lift + .12 * filament) * (.62 + .55 * settings.intensity) *
    (display ? display.brightness * (.65 + .45 * display.intensity) : 1);
  const warm = saber.active ? ridge(progress - .12, .14) * ridge(y, .24) : 0;
  return mix(color, white, clamp((core + .15 * filament) * lit + .86 * front + .36 * warm))
    .map(value => value * Math.max(base, power * (saber.active ? 1 : progress), .78 * front, .52 * warm));
}

function overlay(event, { x, height: y, z, phase, id }, age) {
  const { kind } = event;
  const r = Math.hypot(x, z);
  const d = Math.hypot(x, y - .48, z);
  const grain = id * 2.39996;
  switch (kind) {
    case 'part':
    case 'assemble':
    case 'preview':
    case 'confirm': {
      const origin = kind === 'part' ? [.82, .63, .50, .32, .13, .50, .57, .40][event.part] : .48;
      const head = ridge(Math.hypot(x, y - origin, z) - 1.12 * age, .16);
      return [Math.max(head, ridge(d, .28) * ridge(age, .36)), colors[event.crystal], .74 * head];
    }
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
      if (kind === 'diagonal') {
        const [dx, dy, dz] = event.vector;
        distance = (duel ? inward + .05 : x * dx + .67) + (y - .51) * dy + z * dz;
      }
      const gap = distance - age * (1.05 + .65 * strength) * (event.blade === 'shoto' ? 1.32 : 1);
      const hot = ridge(gap, width);
      return [Math.max(hot, ridge(gap + .11, width + .16) * (.42 + .44 * strength)), colors[event.crystal], hot * (.66 + .33 * strength)];
    }
  }
}

export function addPreviewClash(events, strike) {
  const other = events.filter(event => event.duel && event.slot !== strike.slot && !event.matched &&
    ['horizontal', 'vertical', 'diagonal', 'thrust', 'block'].includes(event.kind) && strike.time - event.time < .58 &&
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
    let light;
    if (state.scene === 'entrance') {
      const { x, height, z, phase } = point;
      const dust = wave(15 * height + 4 * phase - 2.9 * time) ** 11 * wave(5 * x - 7 * z + 4.6 * height + time * .7) ** 8;
      light = gold.map(value => value * (.17 * (1 - height) ** 4 + .14 * dust));
    } else light = saberLight(state.sabers[state.duel ? 0 : state.slot], point, time, state.display);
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
