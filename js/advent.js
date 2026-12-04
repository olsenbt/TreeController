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

export const adventEffects = [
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
  const specials = {
    3: { name: 'Omnitrix', activity: 'omnitrix' },
    4: { name: 'S.H.I.E.L.D.', activity: 'marvel' },
  };
  const opening = adventEffects.map(effect => season === 2026 && specials[effect.day]
    ? { day: effect.day, key: effect.key, ...specials[effect.day] } : effect);
  return [...opening, ...order.map((script, index) => {
    const day = index + adventEffects.length + 1;
    return { ...byScript.get(script), day, key: 'calendar-' + day };
  })];
}

const TAU = Math.PI * 2;
const wrap = (value, period) => ((value % period) + period) % period;
const mix = (base, highlight, strength) => base.map((value, channel) =>
  .4 * (value + (highlight[channel] - value) * strength));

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
