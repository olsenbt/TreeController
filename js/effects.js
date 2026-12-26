import { alienEffects } from './omnitrix-aliens.js';

export const effects = [
  { script: 'neon_sign', name: 'Neon Sign', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['ff003f', '9b00ff', '00eaff'], detail: 'Neon tubes descend through dark gaps, with a soft halo and an occasional sputter.' },
  { script: 'santas_jacket', name: 'Santa’s Jacket', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['d3000c', 'ffe5bc', 'ffa000'], detail: 'Crimson velvet, warm fur trim, and a gold buckle with a slow glint.' },
  { script: 'snow_globe', name: 'Snow Globe', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['001048', 'eaf8ff'], detail: 'Icy flurries swirl and fall through the branches.' },
  { script: 'koi_pond', name: 'Koi Pond', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['000923', '009e98', 'ff7600', 'fff7d3'], detail: 'Two koi circle through turquoise ripples.' },
  { script: 'jellyfish', name: 'Jellyfish', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['00001b', '00fff0', '9300ff'], detail: 'Cyan bells float upward with violet tentacles trailing below.' },
  { script: 'solar_eclipse', name: 'Solar Eclipse', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['000a42', 'ff9500', '01020a'], detail: 'An amber corona follows a dark disc across a blue sky.' },
  { script: 'pinball', name: 'Pinball', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['020015', 'ff005e', '00dfff'], detail: 'Pink and cyan lights bounce between branches with trails behind them.' },
  { script: 'gingerbread_village', name: 'Gingerbread Village', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['3c0905', 'ffa000', '5996ff'], detail: 'Golden windows flicker under snowy rooflines.' },
  { script: 'lighthouse', name: 'Lighthouse', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['000733', '004dc0', 'ffbe00'], detail: 'A warm searchlight sweeps through blue fog.' },
  { script: 'neon_equalizer', name: 'Neon Equalizer', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['00d4ff', '00ff38', '6300ff', 'ff0081'], detail: 'Eight colored meter bars dance to a repeating rhythm.' },
  { script: 'prism_rift', name: 'Prism Rift', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['f4007d', 'fff5e5', '00b8f4', 'd25200'], detail: 'A tilted seam of white light splits into magenta and cyan as it cuts through the tree.' },
  { script: 'lantern_bloom', name: 'Lantern Bloom', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['ff4800', 'ff0074', '00ceff', '8a00ff'], detail: 'Lanterns ignite inside the branches and expand into overlapping shells of light.' },
  { script: 'aurora_curtain', name: 'Aurora Curtain', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['00ff48', '7200ff', '00ffa1', '004aff'], detail: 'Green and violet curtains ripple up the tree.' },
  { script: 'comet_trails', name: 'Comet Trails', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['ff7900', '006aff', 'ffce59', '55caff'], detail: 'Gold and ice-blue comets spiral down the branches.' },
  { script: 'warm', name: 'Warm Glow', kind: 'palette', colors: ['ffdf9b', 'e5a858'],
    rgb: [215, 185, 50], detail: 'A steady, golden glow.' },
  { script: 'red_green', name: 'Red & Green', kind: 'palette', palette: ['00ff00', 'ff0000'] },
  { script: 'rainbow', name: 'Rainbow', kind: 'animation', colors: ['fc8ecc', '7cceff', 'ffd67d', '86eab8'],
    detail: 'A rainbow rolls along the strand.' },
  { script: 'rainbowSpin', name: 'Rainbow Spin', kind: 'spatial', colors: ['bf9ff9', '75dfb4', 'fd9dae', '7ccaff'],
    detail: 'Color rotates around the tree’s center.' },
  { script: 'rainbowMove', name: 'Rainbow Stripes', kind: 'spatial', colors: ['f6bd6d', 'ef87bc', '7adccf', '8bacff'],
    detail: 'Rainbow bands climb through the branches.' },
  { script: 'line', name: 'Vertical Sweep', kind: 'spatial', colors: ['9aefae', '83d6f7'],
    detail: 'A sheet of light sweeps the tree along each axis.' },
  { script: 'huskies', name: 'Huskies', kind: 'palette', palette: ['32006e', 'ffc700'] },
  { script: 'cougars', name: 'Cougars', kind: 'palette', palette: ['a60f2d', '4d4d4d'] },
  { script: 'seahawks', name: 'Seahawks', kind: 'palette', palette: ['002244', '69be28'] },
  { script: 'vikings', name: 'Vikings', kind: 'palette', palette: ['ffc62f', '4f2683'] }
];

export const experiments = [
  { script: 'map_sweep', name: 'LED Map Sweep', kind: 'spatial', requiresUpdatedPi: true, colors: ['fe977d', '96eea7', '79cafd'],
    detail: 'Check alignment with red X, green Y, and blue Z slices.' }
];

export const effectByScript = new Map([...effects, ...experiments, ...alienEffects].map(effect => [effect.script, effect]));
export const warm = effectByScript.get('warm');
export const off = { script: 'stop', name: 'Tree off', colors: [], detail: 'Choose an effect or turn the tree back on.' };

export function swatches(effect) {
  return effect.colors || effect.palette || warm.colors;
}

export function palettePath(palette) {
  return '/set_colors?' + new URLSearchParams(palette.map((hex, index) => ['color' + (index + 1), hex.replace(/^#/, '')]));
}

export function effectPath(effect) {
  if (effect.palette) return palettePath(effect.palette);
  if (effect.rgb) return '/set_lights?' + new URLSearchParams({r: effect.rgb[0], g: effect.rgb[1], b: effect.rgb[2]});
  return '/run_script?' + new URLSearchParams({ script: effect.script });
}

export function archiveEffect(entry) {
  return { ...effectByScript.get(entry.script), ...entry, kind: undefined, key: 'advent-' + entry.day };
}
