const SECONDS_PER_DAY = 86400;

export function christmasDate(now) {
  const year = now.getFullYear();
  const dayAfter = new Date(year, 11, 26);
  return new Date(now >= dayAfter ? year + 1 : year, 11, 25);
}

function parts(seconds) {
  return {
    days: Math.floor(seconds / SECONDS_PER_DAY),
    hours: Math.floor(seconds / 3600) % 24,
    minutes: Math.floor(seconds / 60) % 60,
    seconds: seconds % 60,
  };
}

function unit(value, word) {
  return value + ' ' + word + (value === 1 ? '' : 's');
}

export function countdown(mode, now, nextUnlock) {
  const target = christmasDate(now);
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  const remaining = parts(seconds);
  const localDay = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const sleeps = Math.max(0, (localDay(target) - localDay(now)) / 86400000);
  const time = value => unit(value.hours, 'hour') + ' ' + unit(value.minutes, 'min') + ' ' + unit(value.seconds, 'second');
  const formats = [
    unit(remaining.days, 'day') + ' ' + time(remaining),
    unit(remaining.days, 'day'),
    unit(Math.floor(seconds / 3600), 'hour'),
    unit(Math.floor(seconds / 60), 'minute'),
    unit(seconds, 'second'),
    unit(sleeps, 'Sleep')
  ];
  if (mode !== 6) return ['Countdown to Christmas', formats[mode]];
  if (!nextUnlock) return ['Until the next effect unlocks', 'No scheduled unlocks'];
  const nextSeconds = Math.max(0, Math.ceil((nextUnlock - now) / 1000));
  const next = { ...parts(nextSeconds), hours: Math.floor(nextSeconds / 3600) };
  return ['Until the next effect unlocks', time(next)];
}

const openingEffects = [
  { script: 'disco', name: 'Disco', colors: ['fe2292', '6c3bff', '1cbcff', '30ee80', 'ffbc2a', 'ff4622'],
    detail: 'Rotating color tiles catch glints of white like a mirror ball.' },
  { script: 'spiderman_webs', name: 'Spider-Man', colors: ['c60818', '0c28b5', 'ffffff'],
    detail: 'White webs shoot up a red and blue tree, then split and trail behind.' },
  { script: 'snow_globe', name: 'Snow Globe', colors: ['06193f', 'eaf8ff'],
    detail: 'Icy flurries swirl and fall through the branches.' },
  { script: 'gilded_ribbons', name: 'Gilded Ribbons', colors: ['052a13', 'ffd970', 'ff6f34'],
    detail: 'Gold and copper ribbons wind up an evergreen tree.' },
  { script: 'starburst', name: 'Starburst', colors: ['a64dff', '30daff', 'ff4591', 'fff5d8'],
    detail: 'Jewel-colored bursts expand from different heights and leave glowing rings.' },
].map((effect, index) => ({ ...effect, day: index + 1, key: 'calendar-' + (index + 1), kind: 'spatial', requiresUpdatedPi: true }));

const december2026 = [
  { script: 'advent_fireplace', name: 'Fireplace', colors: ['550000', 'dd1402', 'ff6806', 'ffdb34'],
    detail: 'Red embers and orange flames flicker at the base as yellow tongues of fire sway up the branches.',
    preview: previewFireplace },
  { script: 'advent_northern_lights', name: 'Northern Lights & Shooting Stars',
    colors: ['02040e', '26ee90', '7143fc', 'a4ceff', 'fff9e1'],
    detail: 'Green and violet aurora curtains ripple as white shooting stars streak across the sky.',
    preview: previewNorthernLights },
  { script: 'advent_windy_day', name: 'Windy Day', colors: ['f7fbff', '85929e'],
    detail: 'White gusts curl around the branches, lifting and thinning as they go.',
    preview: previewWind },
  { script: 'advent_vintage_cycle', name: 'Old-School Christmas Lights', kind: 'animation',
    colors: ['ff0000', 'ff5a00', 'ffcf00', '00ff00', '003fff', 'a000ff', 'ffd7a5'],
    detail: 'The whole tree holds one solid color for five seconds, then clicks to the next.',
    preview: previewVintage },
  { script: 'advent_rudolph', name: 'Find Rudolph', kind: 'animation', colors: ['ff0000'],
    detail: 'Find the one red bulb before it moves to another branch. It stays put for ten seconds.',
    preview: previewRudolph },
].map((effect, index) => ({
  kind: 'spatial', ...effect, day: index + 5, key: 'calendar-' + (index + 5), requiresUpdatedPi: true,
}));

export const adventEffects = [...openingEffects, ...december2026];

const order = [
  'rainbowMove',
  'fairy', 'ocean', 'spin', 'waterfall', 'rainbowSpin', 'shimmer',
  'classic', 'sparkleWaves', 'comet_trails', 'galaxy', 'spotlight', 'xmasflip',
  'lavalamp', 'rainbowwheel', 'rain', 'rainbowflip', 'fire', 'twinkle', 'vintage'
];
const additions = [
  { script: 'waterfall', name: 'Waterfall', colors: ['61a5ff', '9febff'] },
  { script: 'fire', name: 'Embers', colors: ['ec724a', 'ffce9c'] },
  { script: 'twinkle', name: 'Starlight', colors: ['d1ae78', 'fff0c4'] },
];

export function calendarEffects(archive, originals, season) {
  const byScript = new Map([...archive, ...originals, ...additions].map(effect => [effect.script, effect]));
  const scheduled = [...openingEffects, ...order.map((script, index) => {
    const day = index + openingEffects.length + 1;
    return { ...byScript.get(script), day, key: 'calendar-' + day };
  })];
  if (season === 2026) {
    scheduled[2] = { day: 3, key: 'calendar-3', name: 'Omnitrix', activity: 'omnitrix' };
    scheduled[3] = { day: 4, key: 'calendar-4', name: 'S.H.I.E.L.D.', activity: 'marvel' };
    for (const effect of december2026) scheduled[effect.day - 1] = effect;
    scheduled[9] = { day: 10, key: 'calendar-10', name: 'The Gathering', activity: 'gathering' };
    scheduled[10] = { day: 11, key: 'calendar-11', name: 'Jurassic Park', activity: 'jurassic' };
  }
  return scheduled;
}

const TAU = Math.PI * 2;
const wrap = (value, period) => ((value % period) + period) % period;
const blend = (base, highlight, strength) => base.map((value, channel) =>
  value + (highlight[channel] - value) * strength);
const mix = (base, highlight, strength) => blend(base, highlight, strength).map(channel => .4 * channel);
const wave = phase => .5 + .5 * Math.sin(phase);
const bound = value => Math.max(0, Math.min(value, 1));
const starPaths = [[2.1, -2.7, .91, 1], [8.4, 1.25, .83, -1], [14.7, .30, .96, 1]];

function previewFireplace({ height, phase }, elapsed, colors) {
  const turn = TAU * elapsed / 12;
  const lean = .8 * Math.sin(2 * phase - 3 * turn);
  const tongue = wave(4 * phase + 9 * height - 5 * turn + lean);
  const flicker = wave(7 * phase - 11 * height + 9 * turn);
  const reach = .26 + .57 * tongue + .13 * flicker;
  const glow = bound((reach - height) * 3.6) * (.68 + .32 * flicker);
  const heat = bound(1 - 1.16 * height + .13 * flicker - .14 * (1 - tongue));
  const segment = Math.min(2, Math.floor(heat * 3));
  return blend(colors[segment], colors[segment + 1], heat * 3 - segment)
    .map(channel => .28 * channel * (glow + .1 * (1 - height) * (1 - glow)));
}

function previewNorthernLights({ height, phase }, elapsed, [dark, green, violet, tail, tip]) {
  const time = elapsed % 20;
  const turn = TAU * time / 20;
  const drape = .5 + .17 * Math.sin(2 * phase + turn) + .13 * Math.cos(3 * phase - 2 * turn);
  const ribbon = bound(1 - Math.abs(height - drape) / .28) * wave(3 * phase + 15 * height - 4 * turn) ** 2;
  const overglow = bound(1 - Math.abs(height - drape - .25) / .22) * wave(2 * phase - 3 * turn) ** 2;
  let light = blend(blend(dark, green, ribbon * .71), violet, overglow * .70);
  for (const [start, angle, rise, direction] of starPaths) {
    const age = (time - start) / 1.45;
    if (age < 0 || age >= 1) continue;
    const behind = direction * (wrap(phase - angle - direction * 2.9 * age + Math.PI, TAU) - Math.PI);
    const along = bound(behind < 0 ? 1 + behind / .99 : 1 - behind / .36);
    const cross = bound(1 - Math.abs(height - rise + .54 * age + .186 * behind) / .153) ** 1.6;
    const core = bound(1 - Math.abs(behind) / .29);
    const fade = Math.min(1, age * 9, (1 - age) * 6);
    light = blend(light, blend(tail, tip, core), fade * along * cross);
    break;
  }
  return light.map(channel => .28 * channel);
}

function previewWind({ height, phase }, elapsed, [white]) {
  const turn = TAU * elapsed / 16;
  const wind = 3 * turn + .47 * Math.sin(3 * turn);
  const weave = .9 * Math.sin(height * 7 + 2 * turn);
  const strength = wave(2 * phase - 11 * height - wind + weave) ** 6;
  const whorl = wave(3 * phase + 18 * height - 5 * turn - weave) ** 11;
  const gust = .38 + .62 * wave(phase + 7 * height - 2 * turn) ** 2;
  const opacity = bound(.015 + .93 * strength * gust + .36 * whorl * (1 - strength));
  return white.map(channel => .28 * channel * opacity);
}

function previewVintage(_point, elapsed, colors) {
  return colors[Math.floor(elapsed / 5) % colors.length].map(channel => .28 * channel);
}

function previewRudolph({ id }, elapsed, [red], count) {
  const jump = Math.floor(elapsed / 10) * .61803398875 + .437;
  return id === Math.floor((jump % 1) * count) ? red.map(channel => .28 * channel) : [0, 0, 0];
}

export const adventPreviews = new Map(Object.entries({
  disco({ id, height, phase }, t, colors) {
    const position = wrap(phase * 2.3 + height * 5.6 + t * 2, 12);
    const tile = Math.floor(position);
    const facet = 1 - 2 * Math.abs(position - tile - .5);
    const beat = .5 - .5 * Math.cos(TAU * t * 2);
    if ((id * 73 + Math.floor(t * 2 % 24) * 29) % 101 < 6 && beat > .75 && facet > .52) return [135, 130, 127];
    return colors[(tile + (Math.floor(height * 5) % 2) * 3) % colors.length]
      .map(channel => channel * (.12 + .16 * beat + .12 * facet));
  },
  spiderman_webs({ height, phase }, t, colors) {
    const cadence = 2.65;
    const head = (t % cadence) * .93 - .16;
    const heading = Math.floor(t / cadence) * Math.PI / 6;
    const offset = Math.abs(wrap(phase - heading - .64 * height + Math.PI / 2, Math.PI) - Math.PI / 2);
    const fork = .16 + height * .54;
    const strand = Math.max(0, 1 - Math.min(offset, Math.abs(offset - fork)) / .33);
    const crossbar = Math.max(0, 1 - Math.abs((height * 5.5) % 1 - .5) * 5);
    const mesh = Math.max(strand, crossbar * Math.max(0, 1 - offset / (fork + .26)));
    const trail = head - height;
    const strength = Math.min(1, 2 * mesh * Math.max(0, 1 - Math.abs(trail) / (trail < 0 ? .08 : .62)));
    return mix(colors[Math.cos(2 * phase + 5 * height) > -.25 ? 0 : 1], colors[2], strength);
  },
  snow_globe({ id, height, phase }, t, colors) {
    const scatter = (id * 47 % 127) / 127;
    const cycle = t / 12;
    const falling = wrap((height + .12 * Math.sin(phase * 2)) * 2.8 + .58 * scatter + cycle * (6 + Math.floor(scatter * 3)), 1);
    const swirl = .60 + .40 * Math.cos(phase * 1.6 - cycle * TAU * 3);
    return mix(colors[0], colors[1], Math.max(0, 1 - falling * 5.8) * swirl);
  },
  gilded_ribbons({ height, phase }, t, colors) {
    const crest = Math.cos(phase - height * 10.5 + t * .95);
    return mix(colors[0], colors[crest > 0 ? 1 : 2], Math.max(0, (Math.abs(crest) - .65) / .35) ** 2);
  },
  starburst({ x, y, z }, t, colors) {
    const burst = Math.floor(t / 1.85) % 3;
    const gap = (t % 1.85) * .68 - Math.hypot(x, y - [.41, -.20, .12][burst], z);
    const rim = Math.max(0, 1 - Math.abs(gap) * 10);
    const echo = Math.max(0, 1 - Math.abs(gap - .23) * 8) * .62;
    const strength = Math.max(rim, echo);
    return strength > .75 ? mix(colors[burst], colors[3], (strength - .75) * 4)
      : mix([9, 4, 20], colors[burst], strength / .75);
  },
}));
