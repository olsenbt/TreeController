export const alienEffects = [
  ['heatblast', 'Heatblast', ['180101', 'ff670a', 'fff492'], 'Molten orange flames climb through red embers.'],
  ['wildmutt', 'Wildmutt', ['090200', 'ff7515', 'ffe296'], 'Amber light prowls the branches before three bright claws sweep across them.'],
  ['diamondhead', 'Diamondhead', ['051e23', '60e4c5', 'e9fff6'], 'Jade facets catch a moving edge of white light.'],
  ['xlr8', 'XLR8', ['020821', '16b2ff', 'd8ffff'], 'A cyan speed trail races around the tree.'],
  ['grey_matter', 'Grey Matter', ['0d1419', 'b2dac0', 'c4ff7a'], 'Tiny lime signals travel through a silver-green neural network.'],
  ['four_arms', 'Four Arms', ['160104', 'db181f', 'fff0ca'], 'Four red shockwaves surge up the branches.'],
  ['stinkfly', 'Stinkfly', ['061102', '60cb23', 'e8ff58'], 'Lime vapor rises under bright yellow-green wingbeats.'],
  ['ripjaws', 'Ripjaws', ['01051e', '0c9dd5', 'd2ffed'], 'Deep-water ripples break into rows of icy white teeth.'],
  ['upgrade', 'Upgrade', ['000803', '22eb5c', 'cbffdc'], 'Green circuit traces light up as bright packets race through them.'],
  ['ghostfreak', 'Ghostfreak', ['070314', '906ccc', 'f6bfff'], 'Violet wisps drift around a single, roving eye.'],
].map(([id, name, colors, detail]) => ({ id, name, colors, detail, script: 'omnitrix_' + id, requiresUpdatedPi: true }));

const wave = phase => .5 + .5 * Math.sin(phase);
const patterns = {
  heatblast: (h, a, t) => wave(a * 3 + h * 10 - t * 5 + wave(a * 7 - h * 17 + t * 2)) * (1 - .45 * h),
  wildmutt: (h, a, t) => .6 * wave(a * 2 - t * 2 + h * 7) ** 3 + .4 * wave(h * 20 + a * 4 - t * 7) ** 7,
  diamondhead: (h, a, t) => .24 + .56 * wave(Math.floor(a * 2 + h * 4) - t * 2) + .2 * wave(h * 20 + a * 6 - t * 4) ** 9,
  xlr8: (h, a, t) => wave(a - h * 5.5 - t * 5) ** 12,
  grey_matter: (h, a, t) => .43 * wave(h * 17 + a * 3 - t * 3) + .57 * wave(a * 6 - h * 25 + t * 2) ** 8,
  four_arms: (h, a, t) => .29 + .71 * wave(a * 4 + h * 12 - t * 4) ** 5,
  stinkfly: (h, a, t) => .56 * wave(h * 18 + a * 3 - t * 4) ** 2 + .44 * wave(a * 4 + t * 5 - h * 7) ** 7,
  ripjaws: (h, a, t) => .72 * wave(h * 23 + a * 4 + t * 3) * wave(h * 15 - a * 5 - t * 2) + .28 * wave(a * 12 + h * 19 - t * 5) ** 6,
  upgrade: (h, a, t) => Math.max(wave(a * 10) ** 8, wave(h * 70) ** 8) * (.24 + .76 * wave(h * 21 + a * 2 - t * 5) ** 4),
  ghostfreak: (h, a, t) => wave(a * 3 - h * 12 + t + Math.sin(t + h * 7)) ** 4 * (.55 + .45 * wave(h * 5 + t)),
};

export const alienPreviews = new Map(alienEffects.map(({ id, script }) => [script, ({ height, phase }, time, colors) => {
  const glow = Math.min(1, patterns[id](height, phase, time));
  const step = glow < .75 ? 0 : 1;
  const blend = step ? (glow - .75) * 4 : glow / .75;
  return colors[step].map((value, channel) => .43 * (value + (colors[step + 1][channel] - value) * blend));
}]));
