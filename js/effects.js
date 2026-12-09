import { alienEffects } from './omnitrix-aliens.js';

export const effects = [
  { script: 'neon_sign', name: 'Neon Sign', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['ff0854', 'ad18ff', '07f8ff'], detail: 'Neon tubes descend through dark gaps, with a soft halo and an occasional sputter.' },
  { script: 'santas_jacket', name: 'Santa’s Jacket', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['ab071d', 'ffe5bc', 'f19717'], detail: 'Crimson velvet, warm fur trim, and a gold buckle with a slow glint.' },
  { script: 'snow_globe', name: 'Snow Globe', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['06193f', 'eaf8ff'], detail: 'Icy flurries swirl and fall through the branches.' },
  { script: 'koi_pond', name: 'Koi Pond', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['030e17', '136f7b', 'ffad51', 'fff7d3'], detail: 'Two koi circle through turquoise ripples.' },
  { script: 'jellyfish', name: 'Jellyfish', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['030516', 'b1fffc', 'b454ff'], detail: 'Cyan bells float upward with violet tentacles trailing below.' },
  { script: 'solar_eclipse', name: 'Solar Eclipse', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['0f112d', 'ffbe3d', '01020a'], detail: 'An amber corona follows a dark disc across a blue sky.' },
  { script: 'pinball', name: 'Pinball', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['05030e', 'ff4190', '2ce1ff'], detail: 'Pink and cyan lights bounce between branches with trails behind them.' },
  { script: 'gingerbread_village', name: 'Gingerbread Village', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['3c0905', 'ffc148', '9fb3d2'], detail: 'Golden windows flicker under snowy rooflines.' },
  { script: 'lighthouse', name: 'Lighthouse', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['030c25', '22689b', 'ffea7e'], detail: 'A warm searchlight sweeps through blue fog.' },
  { script: 'neon_equalizer', name: 'Neon Equalizer', kind: 'spatial', requiresUpdatedPi: true,
    colors: ['26dcff', '35f672', '7c52ff', 'ff46a9'], detail: 'Eight colored meter bars dance to a repeating rhythm.' },
  { script: 'prism_rift', name: 'Prism Rift', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['f74aa8', 'fff5e5', '19d4ff', 'ff9e47'], detail: 'A tilted seam of white light splits into magenta and cyan as it cuts through the tree.' },
  { script: 'lantern_bloom', name: 'Lantern Bloom', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['ff7026', 'ff46a0', '57e1ff', 'b472ff'], detail: 'Lanterns ignite inside the branches and expand into overlapping shells of light.' },
  { script: 'aurora_curtain', name: 'Aurora Curtain', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['62e5b4', '7a63e6', 'a1ffd4', '72bafb'], detail: 'Mint and violet curtains ripple up the tree.' },
  { script: 'comet_trails', name: 'Comet Trails', kind: 'spatial', featured: true, requiresUpdatedPi: true,
    colors: ['ffbe77', '5ba9ff', 'fff2c9', 'a5d2ff'], detail: 'Gold and ice-blue comets spiral down the branches.' },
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
