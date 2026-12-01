export const effects = [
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

export const effectByScript = new Map([...effects, ...experiments].map(effect => [effect.script, effect]));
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
