// Seconds relative to Pacific midnight. The browser preview and offline baker use
// the same choreography. The Pi only has to select and transmit a packed frame.
export const show = { day: 20, build: 300, finale: 90, party: 24 };
const tau = Math.PI * 2;
const colors = ['ff0066','ff3900','ffb400','42ff00','00ffd0','0084ff','5900ff','d600ff']
  .map(hex => hex.match(/../g).map(c => parseInt(c, 16)));
const gold = [255, 135, 0], ice = [0, 220, 255], white = [255, 231, 165], violet = [99, 0, 255];
const frac = x => x - Math.floor(x);
const wave = x => .5 + .5 * Math.cos(x);
const line = (x, r) => Math.max(0, 1 - Math.abs(x) / r);
const random = n => frac(Math.sin(n * 78.233 + 9.41) * 43758.5453);
const pick = n => colors[Math.floor(frac(n) * colors.length)];
const scale = (color, amount) => color.map(c => c * amount);
const plus = (c, d, a) => c.map((v, i) => v + d[i] * a);

// A 3 × 5 display repeated on opposite sides of the cone. Keep the digits
// below the sparse tip, with space above and below for the second hand.
const digits = ['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717'];
function numeral(n, h, xPos, z) {
  const row = Math.floor((.59 - h) / .087);
  if (row < 0 || row > 4 || Math.abs(z) < .035) return false;
  // Project onto a vertical plane so strokes don't flare at the wide base.
  const pos = z > 0 ? xPos : -xPos;
  const x = Math.floor(n < 10 ? pos / .076 + 1.5 : pos / .046 + 3.5);
  if (x < 0 || x >= (n < 10 ? 3 : 7) || x === 3) return false;
  const d = x < 3 && n >= 10 ? Math.floor(n / 10) : n % 10;
  return Boolean(Number(digits[d][row]) & (4 >> (x % 4)));
}

function countdown(h, a, t, seed, point) {
  const n = Math.ceil(-t), beat = frac(t);
  const ink = n <= 10 ? (n % 2 ? [255, 35, 0] : gold) : n <= 30 ? ice : gold;
  if (numeral(n, h, point.x, point.z)) return scale(ink, .82 + .18 * (1 - beat));
  if (h < .115) {
    const elapsed = frac(a / tau + .25);
    return scale(elapsed < -t / 60 ? ink : violet, elapsed < -t / 60 ? .85 : .08);
  }
  if (h > .65) {
    const strike = line(h - (.98 - beat * .42), .1);
    return scale(h > .9 ? white : ink, .05 + .95 * strike + (h > .9 ? .85 * (1 - beat) ** 5 : 0));
  }
  return scale(violet, .015 + .045 * seed);
}

function chimes(h, a, t, seed) {
  const night = t >= -show.build;
  const phase = t * tau / show.day;
  const speed = !night ? 1 : t < -180 ? 2 : t < -120 ? 4 : 8;
  const turn = phase * speed;
  const stripe = wave(3 * a + h * 14 - turn * 2);
  const glow = scale(violet, .055 + .43 * stripe ** 3);
  const star = wave(phase * 7 + seed * 58) ** 24;
  if (!night) {
    const sweep = wave(2 * a - 11 * h - phase * 3);
    return plus(plus(glow, ice, .8 * sweep ** 7), gold, Math.max(star * seed, stripe ** 33));
  }
  const hand = wave(a - turn) ** 19;
  const lift = line(h - (frac(t / (10 / speed)) * 1.4 - .2), .18);
  const marks = wave(12 * a) ** 12 * (.25 + .65 * wave(turn + 9 * h));
  return plus(plus(glow, t < -120 ? ice : [255, 0, 59], hand + lift * .6), gold, marks + star * .5);
}

// Deterministic shells on a cylinder. A rising tail, expanding spokes, falling
// embers and a fading core share the same center across the azimuth seam.
function shell(rgb, h, a, t, i, interval) {
  const age = t - i * interval;
  if (age < 0 || age > 2.75) return rgb;
  const center = .43 + .45 * random(i + 12);
  const angle = i * 2.4 + .95;
  const dx = Math.sin((a - angle) * .5) * .46;
  const palette = pick(i * .381);
  if (age < .65) {
    const y = center * (1 - (1 - age / .65) ** 2);
    return plus(rgb, white, line(dx, .065) * line(h - y, h > y ? .07 : .29));
  }
  const s = age - .65;
  const dy = h - center + .135 * s * s;
  const distance = Math.hypot(dx, dy);
  const radius = .46 * (1 - Math.exp(-2.25 * s));
  const spokes = wave(11 * Math.atan2(dy, dx) + i);
  const tail = line(distance - radius, .1 + .055 * s) * (.3 + .95 * spokes ** 3);
  const blaze = line(distance, .23) * Math.max(0, 1 - s * 3);
  const ember = wave(84 * distance + 12 * i) ** 6 * spokes * line(distance - .8 * radius, .14);
  return plus(plus(rgb, palette, tail * (1 - s / 2.1)), white, blaze + ember * .68 * (1 - s / 2.1));
}

function celebration(h, a, t, seed) {
  const party = t >= show.finale;
  if (party) t = (t - show.finale) % show.party;
  const glitter = wave(t * tau + seed * 146) ** 24;
  if (party) {
    const ribbon = wave(a * 3 - 16 * h + t * tau / 6);
    const color = pick(seed + Math.floor(t / 6) / 4);
    return plus(scale(color, .18 + .75 * ribbon ** 6), gold, glitter * .7);
  }
  // A broad gold impact exactly on the boundary, followed by a spiral fan.
  if (t < 5) {
    const fan = Math.max(0, 1 - Math.abs(h - frac(t * .72 + a / tau)) * 6);
    const impact = Math.max(0, 1 - t / 1.35);
    return plus(scale(pick(a / tau + h * .6 - t * .5), .25 + fan), white, impact + glitter * .32);
  }
  if (t >= 27 && t < 43) {
    const ray = wave(6 * a + h * 13 + Math.sin(t * 1.7) * 6);
    return plus(scale(pick(h + t / 4), .08 + ray ** 3), ice, wave(5 * a - h * 19 + 5 * t) ** 12);
  }
  if (t >= 43 && t < 56) {
    const fall = frac(1.6 * h + seed * .1 + Math.sin(a * 7) + t * .83);
    return plus(scale(gold, .06 + (1 - fall) ** 4), white, glitter * .78);
  }
  if (t >= 84) {
    const wavefront = line(h - (t - 84) * .8, .24);
    return plus(scale(pick(seed), .2 + .7 * glitter), white, wavefront + Math.max(0, 1 - (t - 85.4) / 2) * .65);
  }
  const interval = t < 27 ? 1.07 : t < 72 ? .65 : .39;
  let rgb = scale(violet, .05 + .16 * glitter);
  const last = Math.floor(t / interval);
  for (let i = last; i >= 0 && i * interval >= t - 2.75; i--) rgb = shell(rgb, h, a, t, i, interval);
  return rgb;
}

export function showPixel(point, seconds) {
  const { id, height, azimuth } = point;
  const seed = random(id);
  const scene = seconds >= 0 ? celebration : seconds >= -60 ? countdown : chimes;
  return scene(height, azimuth, seconds, seed, point).map(c => Math.floor(.28 * Math.min(255, Math.max(0, c))));
}
