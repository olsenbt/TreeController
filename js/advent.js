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

const order = [
  'warm', 'stripes', 'aurora_curtain', 'red_green', 'sparkle', 'rainbowMove',
  'fairy', 'ocean', 'spin', 'waterfall', 'rainbowSpin', 'shimmer',
  'classic', 'sparkleWaves', 'comet_trails', 'galaxy', 'spotlight', 'xmasflip',
  'lavalamp', 'rainbowwheel', 'rain', 'rainbowflip', 'fire', 'twinkle', 'vintage'
];
const additions = [
  { script: 'waterfall', name: 'Waterfall', colors: ['61a5ff', '9febff'] },
  { script: 'fire', name: 'Embers', colors: ['ec724a', 'ffce9c'] },
  { script: 'twinkle', name: 'Starlight', colors: ['d1ae78', 'fff0c4'] },
];

export function calendarEffects(archive, originals) {
  const byScript = new Map([...archive, ...originals, ...additions].map(effect => [effect.script, effect]));
  return order.map((script, index) => ({ ...byScript.get(script), day: index + 1, key: 'calendar-' + (index + 1) }));
}
