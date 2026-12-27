import { lightMix } from './omni-catalog.js';

export function adventSeason(now) {
  return now.getFullYear() === 2027 && now.getMonth() === 0 ? 2026 : now.getFullYear();
}

export function adventDate(season, day) {
  return new Date(season, 11, day);
}

export function adventLabel(day) {
  return day === 32 ? 'January 1' : 'December ' + day;
}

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
  const newYear = now >= new Date(2026, 11, 26) && now < new Date(2027, 0, 1);
  const target = newYear ? new Date(2027, 0, 1) : christmasDate(now);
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
  if (mode !== 6) return [newYear ? 'Countdown to New Year’s' : 'Countdown to Christmas', formats[mode]];
  if (!nextUnlock) return ['Until the next effect unlocks', 'No scheduled unlocks'];
  const nextSeconds = Math.max(0, Math.ceil((nextUnlock - now) / 1000));
  const next = { ...parts(nextSeconds), hours: Math.floor(nextSeconds / 3600) };
  return ['Until the next effect unlocks', time(next)];
}

const openingEffects = [
  { script: 'disco', name: 'Disco', colors: ['ff0066', '5800ff', '009aff', '00ff40', 'ffa000', 'ff2800'],
    detail: 'Rotating color tiles catch glints of white like a mirror ball.' },
  { script: 'spiderman_webs', name: 'Spider-Man', colors: ['c60818', '0c28b5', 'ffffff'],
    detail: 'White webs shoot up a red and blue tree, then split and trail behind.' },
  { script: 'snow_globe', name: 'Snow Globe', colors: ['001048', 'eaf8ff'],
    detail: 'Icy flurries swirl and fall through the branches.' },
  { script: 'gilded_ribbons', name: 'Gilded Ribbons', colors: ['003007', 'ffb000', 'ff4100'],
    detail: 'Gold and copper ribbons wind up an evergreen tree.' },
  { script: 'starburst', name: 'Starburst', colors: ['8a00ff', '00cfff', 'ff005a', 'fff5d8'],
    detail: 'Jewel-colored bursts expand from different heights and leave glowing rings.' },
].map((effect, index) => ({ ...effect, day: index + 1, key: 'calendar-' + (index + 1), kind: 'spatial', requiresUpdatedPi: true }));

const december2026 = [
  { day: 5, script: 'advent_fireplace', name: 'Fireplace', colors: ['550000', 'ee1000', 'ff5300', 'ffc000'],
    detail: 'Red embers and orange flames flicker at the base as yellow tongues of fire sway up the branches.',
    preview: previewFireplace },
  { day: 6, script: 'advent_northern_lights', name: 'Northern Lights & Shooting Stars',
    colors: ['02040e', '00ff5c', '6600ff', '3685ff', 'fff9e1'],
    detail: 'Green and violet aurora curtains ripple as white shooting stars streak across the sky.',
    preview: previewNorthernLights },
  { day: 7, script: 'advent_windy_day', name: 'Windy Day', colors: ['f7fbff', '85929e'],
    detail: 'White gusts curl around the branches, lifting and thinning as they go.',
    preview: previewWind },
  { day: 8, script: 'advent_vintage_cycle', name: 'Old-School Christmas Lights', kind: 'animation',
    colors: ['ff0000', 'ff5a00', 'ffcf00', '00ff00', '003fff', 'a000ff', 'ffd7a5'],
    detail: 'The whole tree holds one solid color for five seconds, then clicks to the next.',
    preview: previewVintage },
  { day: 9, script: 'advent_rudolph', name: 'Find Rudolph', kind: 'animation', colors: ['ff0000'],
    detail: 'Find the one red bulb before it moves to another branch. It stays put for ten seconds.',
    preview: previewRudolph },
  { day: 11, script: 'advent_icicle_drip', name: 'Icicle Drip', colors: ['041025', '008aff', 'e5faff'],
    detail: 'White drops fall at different times from blue icicles hanging high in the tree.',
    preview: previewIcicleDrip },
  { day: 12, script: 'advent_sugarplum_waltz', name: 'Sugarplum Waltz', colors: ['2a0046', 'ff009e', '00ffac'],
    detail: 'Pink and mint lights circle a plum-colored tree, trading places from top to bottom.',
    preview: previewSugarplumWaltz },
  { day: 13, script: 'advent_peppermint_pinwheel', name: 'Peppermint Pinwheel', colors: ['4d0a1c', 'ff001c', 'fff1dc'],
    detail: 'Curved red and cream spokes spin around the tree like a peppermint candy.',
    preview: previewPeppermintPinwheel },
  { day: 14, script: 'advent_candlelight_choir', name: 'Candlelight Choir', colors: ['190b06', 'ff5400', 'ffdf9b'],
    detail: 'Rows of amber candles flicker independently among the branches.',
    preview: previewCandlelightChoir },
  { day: 15, script: 'advent_christmas_express', name: 'Christmas Express', colors: ['003821', 'ff000e', 'ff9d00', '00ff30'],
    detail: 'A golden headlamp leads a red engine and two green coaches around the lower branches.',
    preview: previewChristmasExpress },
  { day: 16, script: 'advent_frost_bloom', name: 'Frost Bloom', colors: ['081938', '006cff', '34faff'],
    detail: 'Feathery frost climbs the tree, holds for a moment, then thaws from the tips.',
    preview: previewFrostBloom },
  { day: 17, script: 'advent_barbie_dream_house', name: 'Barbie Dream House',
    colors: ['720044', 'ff006e', 'ff24ce', 'fff0fa'],
    detail: 'Hot pink marquee lights chase up the tree while bubbles of pink and pearl sparkle on every level.',
    preview: previewBarbieDreamHouse },
  { day: 18, script: 'advent_stained_glass', name: 'Stained Glass',
    colors: ['190c29', 'ff0033', '00e681', '002bff', '9200ff', 'ffad00'],
    detail: 'A slow beam lights ruby, jade, sapphire and violet panes in a lattice of gold.',
    preview: previewStainedGlass },
  { day: 20, script: 'advent_jingle_bells', name: 'Jingle Bells',
    colors: ['170e30', 'cc4800', 'ffb000', 'fff3c1'],
    detail: 'Pairs of brass bells swing from different branches, sending soft gold ripples around the tree.',
    preview: previewJingleBells },
  { day: 21, script: 'advent_winter_solstice', name: 'Winter Solstice',
    colors: ['070e34', '0043bc', 'a600f5', 'ff8200', 'fff0bf'],
    detail: 'A low winter sun circles a violet horizon beneath branches washed in deep blue.',
    preview: previewWinterSolstice },
  { day: 22, script: 'advent_toy_workshop', name: 'Toy Workshop',
    colors: ['002b10', 'ff0a00', '00ff50', '007aff', 'ffa100', 'fff0ba'],
    detail: 'Two conveyor belts carry colorful gifts in opposite directions beneath the workshop lights.',
    preview: previewToyWorkshop },
  { day: 23, script: 'advent_santas_sleigh', name: 'Santa’s Sleigh',
    colors: ['101c45', 'ff9300', 'ffe6a0', 'ff0017', '00f74a'],
    detail: 'Three pairs of golden reindeer lights lead a ruby-red sleigh across the midnight branches.',
    preview: previewSantasSleigh },
  { day: 24, script: 'advent_christmas_sparkle', name: 'Christmas Sparkle',
    colors: ['321508', 'ce4400', 'ffb322', 'fff2d6'],
    detail: 'Amber and champagne lights shimmer under a slow gold garland, with warm ivory pinpoints sparkling across the tree.',
    preview: previewChristmasSparkle },
  { day: 25, script: 'advent_christmas_morning', name: 'Christmas Morning',
    colors: ['170c20', 'ff6300', 'ffb629', 'ff0014', '00db48', 'fff5d8'],
    detail: 'A golden sunrise climbs to the star, then ribbons unfurl to reveal a tree full of ruby and emerald ornaments.',
    preview: previewChristmasMorning },
].map(effect => ({
  kind: 'spatial', ...effect, key: 'calendar-' + effect.day, requiresUpdatedPi: true,
}));

const retiredEffects = [
  { script: 'advent_ornament_box', name: 'Ornament Box', colors: ['0a2919', 'ff002c', '00ffb4', '8000ff', 'ff9700'],
    detail: 'Ruby, teal, violet and gold ornaments take turns glowing against evergreen branches.', preview: previewOrnamentBox },
  { script: 'advent_star_topper', name: 'Star Topper', colors: ['1e1042', 'ffb000', 'fff5da'],
    detail: 'A warm white star lights up at the tip, then sends three gold rings down the tree.', preview: previewStarTopper },
].map(effect => ({ ...effect, key: effect.script, kind: 'spatial', requiresUpdatedPi: true }));

const encore = [
  ['Polar Orbit', 'orbit 0055ff 00ffb8', 'Two icy satellites circle a tilted orbit.', 12],
  ['Cranberry Comets', 'drip ff003c ffac00', 'Ruby trails spill down the branches with gold tips.', 8],
  ['Prism Parade', 'prism 8200ff 00ffe5', 'Violet ribbons meet turquoise beams.', 8],
  ['Champagne Fizz', 'rings ff9200 ffe099 sparkle', 'Gold bubbles rise through rings of champagne light.', 8],
  ['Midnight Chimes', 'clock ffaf00 00deff', 'A blue hand passes twelve golden hour marks.', 12],
  ['Happy New Year!', 'fireworks ff8c00 ff005d', 'Golden rockets burst into red and blue stars.', 8],
].map(([name, profile, detail, seconds], index) => ({
  ...lightMix(name, profile, seconds), day: index + 27, key: 'calendar-' + (index + 27), kind: 'spatial', detail,
}));

export const adventEffects = [...openingEffects, ...december2026, ...retiredEffects];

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
    scheduled.push({ day: 26, key: 'calendar-26', name: 'Ultimatrix', activity: 'ultimatrix' }, ...encore);
    scheduled[29] = { day: 30, key: 'calendar-30', name: 'Super Smash Bros. Ultimate', activity: 'smash',
      bonus: { ...scheduled[29], key: 'calendar-30-fizz' } };
    scheduled[18] = { day: 19, key: 'calendar-19', name: 'Jurassic Park', activity: 'jurassic' };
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
const band = (distance, width) => bound(1 - Math.abs(distance) / width);
const previewLight = color => color.map(channel => .28 * channel);
const starPaths = [[2.1, -2.7, .91, 1], [8.4, 1.25, .83, -1], [14.7, .30, .96, 1]];
const bulbPhase = id => TAU * ((id * 389 % 997) / 997);

function ease(value) {
  const progress = bound(value);
  return progress * progress * (3 - 2 * progress);
}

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

function previewIcicleDrip({ height, phase }, elapsed, [night, ice, white]) {
  const column = phase * 6 / TAU;
  const icicle = Math.round(column);
  const center = band(column - icicle, .38);
  const drip = wrap(elapsed / 6 + wrap(icicle, 6) * .29, 1);
  const trail = height - (1.06 - 1.20 * drip);
  const drop = center * band(trail, trail > 0 ? .15 : .055) * Math.min(1, drip * 9, (1 - drip) * 10);
  const hanging = center * bound((height - .56 - .09 * Math.cos(icicle * TAU / 6)) * 3.6);
  return previewLight(blend(blend(night, ice, .76 * hanging), white, drop));
}

function previewSugarplumWaltz({ height, phase }, elapsed, [plum, pink, mint]) {
  const turn = TAU * elapsed / 12;
  const alignment = Math.cos(phase - turn);
  const rise = .5 + .29 * Math.sin(turn);
  const pinkLight = bound(alignment) ** 4 * band(height - rise, .36);
  const mintLight = bound(-alignment) ** 4 * band(height - (1 - rise), .36);
  return previewLight(blend(blend(plum, pink, pinkLight), mint, mintLight));
}

function previewPeppermintPinwheel({ height, phase }, elapsed, [shadow, red, cream]) {
  const turn = TAU * elapsed / 9;
  const spoke = Math.cos(3 * phase + 5.5 * height ** 2 - turn);
  return previewLight(blend(shadow, spoke > 0 ? cream : red, .26 + .74 * Math.abs(spoke) ** .65));
}

function previewCandlelightChoir({ height, phase }, elapsed, [dark, amber, flame]) {
  const turn = TAU * elapsed / 12;
  const row = Math.floor(height * 4);
  const column = phase * 7 / TAU + .5 * row;
  const candle = Math.round(column);
  const wick = band(column - candle, .46);
  const rise = height * 4 - row;
  const flickerPhase = candle * TAU * 2 / 7 + row * 1.84;
  const flicker = .72 + .18 * wave(7 * turn + flickerPhase) + .10 * wave(13 * turn - 2 * flickerPhase);
  const glow = wick * band(rise - .45, .45);
  const tip = wick * band(rise - .63, .24);
  return previewLight(blend(blend(dark, amber, glow * flicker), flame, tip * flicker));
}

function previewChristmasExpress({ height, phase }, elapsed, [pine, red, gold, green]) {
  const turn = TAU * elapsed / 8;
  const distance = wrap(turn - phase, TAU);
  const track = height - (.31 + .075 * Math.sin(phase));
  const lamp = band(distance - .22, .19) * band(track - .02, .10);
  const engine = band(distance - .55, .29) * band(track - .03, .19);
  const coaches = Math.max(band(distance - 1.17, .28), band(distance - 1.81, .28)) * band(track, .16);
  const rails = .22 * Math.max(band(track - .10, .048), band(track + .10, .048));
  const light = blend(blend(pine, gold, rails), red, engine);
  return previewLight(blend(blend(light, green, coaches), gold, lamp));
}

function previewFrostBloom({ height, phase }, elapsed, [night, blue, frost]) {
  const turn = TAU * elapsed / 18;
  const front = -.14 + 1.48 * (.5 - .5 * Math.cos(turn)) ** .72;
  const branches = wave(6 * phase + 15 * height) ** 5;
  const crystals = wave(6 * phase - 25 * height) ** 8;
  const growth = bound((front - height + .15 * branches) * 5);
  return previewLight(blend(blend(night, blue, growth * (.36 + .56 * branches)), frost,
    growth * Math.max(.84 * branches, .36 * crystals)));
}

function previewOrnamentBox({ id, height, phase }, elapsed, [pine, ...ornaments]) {
  const turn = TAU * elapsed / 12;
  const row = Math.floor(height * 6);
  const column = wrap(phase / TAU + row / 18, 1) * 9;
  const sector = Math.floor(column);
  const group = (row * 3 + sector * 5) % ornaments.length;
  const glow = .34 + .66 * wave(turn - group * TAU / 4) ** 3;
  const shape = band(column - sector - .5, .48) * band(height * 6 - row - .5, .48);
  const glint = .16 * wave(3 * turn + id * 2.39996) ** 8;
  return previewLight(blend(pine, ornaments[group], bound(bound(1.35 * shape) * glow + glint * (1 - shape))));
}

function previewStarTopper({ height, phase }, elapsed, [night, gold, white]) {
  const time = elapsed % 12;
  const pulse = time * .15;
  const rings = Math.max(band(height - 1.20 + pulse, .074), .80 * band(height - 1.43 + pulse, .082),
    .59 * band(height - 1.66 + pulse, .09));
  const tip = bound((height - .81) / .17) * (.33 + .67 * band(time - 1.55, 1.25));
  const shimmer = .78 + .22 * wave(5 * phase + TAU * time / 4);
  return previewLight(blend(blend(night, gold, rings * shimmer), white, tip));
}

function previewBarbieDreamHouse({ id, height, phase }, elapsed, [berry, hotPink, bubblegum, pearl]) {
  const turn = TAU * elapsed / 16;
  const seed = bulbPhase(id);
  const floor = wave(25 * height + .45 * Math.sin(3 * phase) - 4 * turn) ** 2;
  const runway = wave(2 * phase - 12 * height + 5 * turn) ** 5;
  const glitter = .83 * wave(8 * turn + seed) ** 15 + .46 * runway * wave(13 * turn - 3 * seed) ** 10;
  const pink = blend(berry, hotPink, .58 + .39 * floor);
  return previewLight(blend(blend(pink, bubblegum, .76 * runway), pearl, bound(glitter)));
}

function previewStainedGlass({ height, phase }, elapsed, [lead, ruby, jade, sapphire, violet, gold]) {
  const turn = TAU * elapsed / 22;
  const around = wrap(phase / TAU, 1) * 6;
  const diagonal = 5 * height + around;
  const cross = 5 * height - around;
  const pane = wrap(Math.floor(diagonal) + 3 * Math.floor(cross), 4);
  const edge = Math.min(band(wrap(diagonal, 1) - .5, .5), band(wrap(cross, 1) - .5, .5));
  const sun = wave(phase - turn + 1.2 * height) ** 3;
  const glass = blend(lead, [ruby, jade, sapphire, violet][pane], .54 + .46 * sun);
  return previewLight(blend(blend(lead, gold, .24 + .33 * sun), glass, ease(edge * 5)));
}

function previewJingleBells({ height, phase }, elapsed, [night, bronze, gold, cream]) {
  const turn = TAU * elapsed / 12;
  const level = Math.min(2, Math.floor(height * 3));
  const strike = 2 * turn - 2.2 * level;
  const swing = phase - 1.7 * level - .72 * Math.sin(strike);
  const distance = height - (.17 + level / 3);
  const shell = band(distance, .16) * Math.abs(Math.cos(swing)) ** 3;
  const ring = band(Math.abs(distance) - .16 * wave(strike - 1.4), .065) * wave(strike) ** 3;
  const clapper = band(distance + .085, .05) * shell * wave(strike) ** 5;
  const brass = blend(night, bronze, .18 + .68 * shell);
  return previewLight(blend(blend(brass, gold, bound(.54 * shell + .64 * ring)), cream, .9 * clapper));
}

function previewWinterSolstice({ height, phase }, elapsed, [night, ice, violet, amber, light]) {
  const turn = TAU * elapsed / 24;
  const horizon = height - .27 - .07 * Math.cos(phase + turn);
  const sun = wave(phase - turn) ** 8;
  const sunset = band(horizon, .19) * (.35 + .65 * sun);
  const halo = band(horizon, .12) * sun;
  const sky = blend(night, ice, .18 + .38 * wave(2 * phase + 6 * height + turn));
  return previewLight(blend(blend(blend(sky, violet, sunset), amber, halo), light, .85 * halo ** 3));
}

function previewToyWorkshop({ height, phase }, elapsed, [pine, red, green, blue, gold, paper]) {
  const cycle = elapsed / 14;
  const upper = height >= .5;
  const track = band(height - (upper ? .66 : .27), .19);
  const position = wrap(phase / TAU * 8 + (upper ? -8 : 8) * cycle + (upper ? .5 : 0), 8);
  const parcel = band(position % 1 - .5, .37) * track;
  const ribbon = band(position % 1 - .5, .105) * track;
  const lamps = wave(6 * phase) ** 6 * band(height - .89, .14) * (.64 + .36 * wave(TAU * 5 * cycle));
  const wrapping = [red, green, blue, gold][(Math.floor(position) + (upper ? 2 : 0)) % 4];
  return previewLight(blend(blend(blend(pine, gold, .28 * track + .61 * lamps), wrapping, ease(1.6 * parcel)), paper, ribbon));
}

function previewSantasSleigh({ id, height, phase }, elapsed, [night, gold, cream, red, green]) {
  const turn = TAU * elapsed / 18;
  const trail = wrap(turn - phase, TAU);
  const flight = .65 + .18 * Math.sin(phase - .65);
  const rise = height - flight;
  const runners = Math.max(band(trail - .50, .25), band(trail - 1.10, .25), band(trail - 1.70, .25));
  const harness = runners * band(Math.abs(rise) - .064, .10);
  const sleigh = band(trail - 2.42, .57) * band(rise + .045, .18);
  const lantern = band(trail - 2.82, .23) * band(rise - .04, .12);
  const stardust = .27 * wave(3 * turn + bulbPhase(id)) ** 9;
  const sky = blend(night, cream, stardust);
  return previewLight(blend(blend(blend(sky, blend(gold, cream, harness), harness), red, sleigh), green, lantern));
}

function previewChristmasSparkle({ id, height, phase }, elapsed, [ember, amber, champagne, ivory]) {
  const turn = TAU * elapsed / 30;
  const seed = bulbPhase(id);
  const bulbs = wave(seed + 7 * turn);
  const garland = wave(2 * phase + 14 * height - 2 * turn) ** 4;
  const shimmer = .72 * bulbs ** 3 + .22 * wave(11 * turn - 2 * seed + phase) ** 5;
  const glint = .86 * wave(13 * turn + seed + 2 * height) ** 22;
  const warm = blend(ember, amber, .60 + .35 * bulbs);
  return previewLight(blend(blend(warm, champagne, bound(shimmer + .31 * garland)), ivory, glint));
}

function previewChristmasMorning({ id, height, phase }, elapsed, [night, sunrise, gold, ruby, emerald, ivory]) {
  const time = wrap(elapsed, 42);
  const turn = TAU * time / 42;
  const seed = bulbPhase(id);
  const dawn = ease((time - 1) / 12) * 1.23 - .15;
  const reveal = ease((time - 11) / 10);
  const dusk = ease((42 - time) / 7);
  const light = ease((dawn - height + .16) / .34);
  const ribbon = band(height - (1.34 - 1.45 * reveal + .12 * Math.sin(2 * phase - 4 * turn)), .18);
  const crown = ease((height - .82) / .17) * ease((time - 10) / 5);
  const ornaments = wave(5 * phase + 18 * height);
  const twinkle = wave(12 * turn + seed) ** 9;
  const hearth = .32 * band(height, .43) * wave(8 * turn + seed) ** 3;
  const preDawn = blend(night, sunrise, .16 + hearth);
  const morning = blend(preDawn, blend(sunrise, gold, light), light);
  const gifts = blend(ruby, emerald, ease(2.6 * ornaments - .8));
  const tree = blend(morning, gifts, reveal * (.46 + .37 * wave(seed + 4 * turn)));
  const starlight = bound(crown * (.75 + .25 * wave(5 * turn)) + .31 * reveal * twinkle);
  const finale = blend(blend(tree, gold, .70 * reveal * ribbon), ivory, starlight);
  return previewLight(blend(preDawn, finale, dusk));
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
