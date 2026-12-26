// Every motion completes whole cycles per loop, including the per-bulb offsets.
const TAU = Math.PI * 2;
const wave = x => .5 + .5 * Math.sin(x);
const fract = x => x - Math.floor(x);
const band = (x, width) => Math.max(0, 1 - Math.abs(x) / width);
const seed = id => fract((id + 17) * .61803398875);
const sparkle = ({ id }, t) => wave(seed(id * 43) * TAU + t * (2 + id % 3)) ** 90;
const twinkle = ({ id }, t) => wave(seed(id * 17) * TAU + t * (1 + id % 3)) ** 4;
const snow = ({ id, height, azimuth }, t) =>
  band(fract(height * 3 + .15 * Math.sin(azimuth * 3 + t) + seed(id * 71) + t * 4 / TAU) - .5, .12) ** 2;
const rings = ({ height }, t) => wave(height * 17 - t * 3) ** 12;
const spiral = ({ height, azimuth }, t) => wave(azimuth + height * 15 - t * 2) ** 8;

// The two values are the intensities of the base and accent colors.
function circuit({ height, azimuth }, t) {
  const axial = fract(azimuth / TAU) * 10;
  const trace = Math.max(band(fract(axial) - .48, .25), band(fract(height * 12) - .48, .21));
  const pulse = trace * wave(height * 21 + Math.floor(axial) * 1.4 - t * 5) ** 5;
  const glow = trace * (.22 + .72 * wave(azimuth * 3 - t * 2));
  return pulse > .53 ? [0, .6 + .4 * pulse] : [.03 + .9 * glow, 0];
}

function flame({ height, azimuth }, t) {
  const plume = wave(azimuth * 4 + height * 9 - t * 5 + Math.sin(azimuth * 7 - t * 3));
  const flicker = wave(azimuth * 9 - height * 11 + t * 8);
  const heat = Math.max(0, Math.min(1, .67 + .6 * plume + .12 * flicker - height));
  return [heat * (1 - heat ** 4), heat ** 5];
}

function alternate(phase, floor = .04) {
  const level = floor + (1 - floor) * phase ** 2;
  return phase > 0 ? [level, 0] : [0, level];
}

export const patterns = {
  circuit: ['Circuit Pulse', 'Pulses race along a grid of glowing traces.', circuit],
  sparkle: ['Sparkle', 'Pinpoints flash over a steady field.', (p, t) => {
    const s = sparkle(p, t);
    return [.28 * (1 - s), s];
  }],
  flame: ['Flame', 'Flickering tongues rise from a hot core.', flame],
  twinkle: ['Twinkle', 'Individual bulbs brighten and fade at different speeds.', (p, t) => {
    const glow = .035 + .96 * twinkle(p, t);
    return p.id % 2 ? [glow, 0] : [0, glow];
  }],
  glow: ['Glow', 'Two colors breathe in alternating waves.', ({ id }, t) => {
    const level = .08 + .9 * wave(t * 2 + (id % 2) * Math.PI);
    return id % 2 ? [level, 0] : [0, level];
  }],
  spiral: ['Double Helix', 'Twin ribbons wind up the tree.', (p, t) => [spiral(p, t), spiral(p, t + Math.PI / 2)]],
  rings: ['Rising Rings', 'Bands of light climb from base to tip.', (p, t) => [rings(p, t), rings(p, t + Math.PI / 3)]],
  snow: ['Snowfall', 'Flurries drift down through a dim sky.', (p, t) => {
    const flake = snow(p, t);
    return [.19 * (1 - flake), flake];
  }],
  curtains: ['Aurora', 'Rippling curtains fold around the branches.', ({ height, azimuth }, t) =>
    alternate(Math.sin(azimuth * 3 + 8 * height + 2 * Math.sin(azimuth + t * 2) - t))],
  sweep: ['Beacon', 'Two beams sweep around the trunk.', ({ azimuth, height }, t) =>
    alternate(Math.cos(azimuth - t * 2 + height * .7) ** 7, .02)],
  chase: ['Strand Chase', 'Light runs along the wire in short trains.', ({ id }, t) =>
    alternate(Math.sin(id * TAU / 42 - t * 5) ** 5)],
  tiles: ['Checkerboard', 'Alternating squares turn around the tree.', ({ height, azimuth }, t) =>
    alternate(Math.sin(azimuth * 4 - t * 2) * Math.cos(height * 22), .4)],
};

export const layers = {
  none: ['None', () => 0],
  sparkle: ['Sparkle', sparkle],
  twinkle: ['Twinkle', twinkle],
  snow: ['Snowfall', snow],
  rings: ['Rising Rings', rings],
  spiral: ['Spiral', spiral],
};

export function validRecipe(recipe) {
  return recipe && typeof recipe.name === 'string' && recipe.name.trim() && recipe.name.length <= 40 &&
    typeof recipe.pattern === 'string' && Object.hasOwn(patterns, recipe.pattern) &&
    typeof recipe.layer === 'string' && Object.hasOwn(layers, recipe.layer) &&
    [4, 8, 12].includes(recipe.seconds) && Number.isInteger(recipe.strength) &&
    recipe.strength >= 0 && recipe.strength <= 100 && Array.isArray(recipe.colors) &&
    recipe.colors.length === 3 && recipe.colors.every(hex => typeof hex === 'string' && /^[a-f0-9]{6}$/i.test(hex));
}

export function studioEffect(recipe) {
  const [title, detail, pattern] = patterns[recipe.pattern];
  const [layerName, layer] = layers[recipe.layer];
  const [base, accent, overlay] = recipe.colors.map(hex => hex.match(/../g).map(pair => parseInt(pair, 16)));
  function rgb(point, seconds) {
    const t = seconds * TAU / recipe.seconds;
    const [a, b] = pattern(point, t);
    const alpha = layer(point, t + 1.2) * recipe.strength / 100;
    return base.map((channel, i) =>
      Math.round((channel * a + accent[i] * b) * (1 - alpha) + overlay[i] * alpha));
  }
  return {
    script: 'studio', name: recipe.name || title, colors: recipe.colors, recipe, rgb,
    detail: recipe.layer === 'none' ? detail : title + ' with ' + layerName,
    preview: (point, seconds) => rgb(point, seconds).map(channel => Math.floor(channel * .28)),
  };
}

export function bakeStudio(effect, model) {
  const fps = model.length >= 750 ? 22 : 30;
  const count = fps * effect.recipe.seconds;
  const data = new Uint8Array(count * model.length * 3);
  let offset = 0;
  for (let frame = 0; frame < count; frame++) {
    for (const point of model) {
      data.set(effect.rgb(point, frame / fps), offset);
      offset += 3;
    }
  }
  return data;
}
