export const crystals = {
  blue: ['Blue', '237bff', 'Stable · focused', 'A disciplined current runs clear through this crystal. It holds a narrow, steady core.'],
  green: ['Green', '32e65d', 'Harmonious · organic', 'Its resonance rolls in soft waves that fold and return.'],
  red: ['Red', 'ff1738', 'Volatile · aggressive', 'Fine fractures release sharp bursts of energy between uneven pulses.'],
  purple: ['Purple', 'a54aff', 'Powerful · intertwined', 'Violet and magenta currents cross and pull apart inside the crystal.'],
  yellow: ['Yellow', 'ffd83d', 'Precise · radiant', 'Successive gold ripples retain their shape as they spread.'],
  white: ['White', 'eaf5ff', 'Pure · calm', 'A clean silver resonance releases brief pinpoints of light.'],
  cyan: ['Cyan', '20e5f0', 'Ethereal · fluid', 'Broad turquoise currents slide past one another with barely a ripple.'],
  orange: ['Orange', 'ff8126', 'Warm · turbulent', 'Warm pockets of plasma knot and unravel around the core.'],
  magenta: ['Magenta', 'f044c9', 'Vibrant · oscillating', 'Two alternating harmonics give the crystal a quick, irregular heartbeat.'],
  black: ['Darksaber', '151a25', 'Dark core · white edge', 'A legendary blade with a dark center bound by a brilliant white edge.'],
};
export const kyber = Object.keys(crystals).filter(key => key !== 'black');
export const blades = { single: 'Single blade', double: 'Double-bladed', crossguard: 'Crossguard', dual: 'Dual wield', shoto: 'Shoto' };
export const bladeDetails = {
  single: 'A white-hot front travels from the base to the crown.',
  double: 'Two colors ignite from the center and roll into opposing currents.',
  crossguard: 'A vertical blade ignites above two turbulent lateral vents.',
  dual: 'Independent emitters send two spirals through the branches.',
  shoto: 'A compact core throws shorter, faster slashes.',
};
export const families = [
  ['Peace and Justice', 'Polished silver, black grips and a balanced core.', '#a2b5bf'],
  ['Power and Control', 'Dark alloys, angular emitters and exposed mechanics.', '#78646a'],
  ['Elemental Nature', 'Leather, weathered wood and curved fittings.', '#9c7654'],
  ['Protection and Defense', 'Engraved bronze, ancient geometry and worn gold.', '#be9360'],
  ['Salvaged Technology', 'Repaired machinery, copper wiring and mismatched metal.', '#77928e'],
];
export const partNames = ['Emitter', 'Upper sleeve', 'Activation switch', 'Lower sleeve', 'Pommel', 'Power assembly', 'Surface finish', 'Accent material'];
const partOptions = [
  ['Fluted crown', 'Forked shroud', 'Rootwood collar', 'Temple aperture', 'Salvaged nozzle'],
  ['Silver barrel', 'Vented casing', 'Wrapped bark', 'Engraved sleeve', 'Repaired housing'],
  ['Inset switch', 'Twin contacts', 'Bone toggle', 'Bronze slider', 'Exposed rocker'],
  ['Ribbed grip', 'Armored grip', 'Leather wrap', 'Cast lattice', 'Wire-wound grip'],
  ['Ringed cap', 'Tapered cap', 'Carved endcap', 'Sealed medallion', 'Coupler plate'],
  ['Balanced cell', 'Surge core', 'Harmonic cell', 'Regulated chamber', 'Rebuilt inverter'],
  ['Brushed silver', 'Darkened steel', 'Weathered wood', 'Aged bronze', 'Oxidized alloy'],
  ['Black ceramic', 'Crimson enamel', 'Natural leather', 'Polished brass', 'Copper wire'],
];
export const partsFor = index => partOptions[index];
export const partEffects = ['Changes the shape and width of energy waves.', 'Changes the movement of the plasma.',
  'Changes the speed and shape of ignition.', 'Changes the current through the branches.', 'Changes the length of dissipating trails.',
  'Controls fluctuation and plasma stability.', 'Changes surface reflections.', 'Changes the trim and fittings.'];
export const displayStyles = {
  living: 'Living Plasma', resonance: 'Kyber Resonance', meditation: 'Blade Meditation', guardian: 'Temple Guardian',
  unstable: 'Unstable Crystal', duality: 'Duality', showcase: 'Lightsaber Showcase',
};
export const defaultSettings = { length: .55, width: .5, stability: .56, intensity: .55, tint: .48 };
export const defaultDisplay = { style: 'living', brightness: .76, speed: .42, intensity: .55, particles: .35,
  stability: .65, frequency: .24, reduced: true };
export const defaultSaber = { crystal: 'blue', secondary: 'cyan', blade: 'single', family: 0,
  parts: Array(8).fill(0), secondaryParts: Array(8).fill(2), settings: defaultSettings, secondarySettings: defaultSettings, signature: '' };

export function bounded(value, fallback) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

function sliderValues(value, defaults) {
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, bounded(value?.[key], fallback)]));
}

export function normalizeDisplay(value) {
  const { style, reduced, ...sliders } = defaultDisplay;
  return { ...sliderValues(value, sliders), style: Object.hasOwn(displayStyles, value?.style) ? value.style : style,
    reduced: typeof value?.reduced === 'boolean' ? value.reduced : reduced };
}

export function validSaber(value) {
  return value && Object.hasOwn(crystals, value.crystal) && Object.hasOwn(crystals, value.secondary) &&
    Object.hasOwn(blades, value.blade) && Array.isArray(value.parts) && [5, 8].includes(value.parts.length) &&
    value.parts.every(part => Number.isInteger(part) && part >= 0 && part <= 4);
}

export function normalizeSaber(value = defaultSaber) {
  const validParts = (parts, defaults) => defaults.map((fallback, index) => Number.isInteger(parts?.[index]) &&
    parts[index] >= 0 && parts[index] < 5 ? parts[index] : fallback);
  return { ...defaultSaber, ...value, parts: validParts(value.parts, defaultSaber.parts),
    secondaryParts: validParts(value.secondaryParts, defaultSaber.secondaryParts),
    family: Number.isInteger(value.family) && families[value.family] ? value.family : 0,
    settings: sliderValues(value.settings, defaultSettings), secondarySettings: sliderValues(value.secondarySettings, defaultSettings),
    signature: legends.some(entry => entry.id === value.signature) ? value.signature : '' };
}

export const legends = [
  ['anakin', 'Anakin Skywalker', 'Jedi Order', 'A bright Graflex-style hilt with an energetic blue current.', 'blue', 'single', [0,0,1,0,0,1,0,0], .49, .78],
  ['obiwan', 'Obi-Wan Kenobi', 'Jedi Order', 'A thin-neck hilt and disciplined blue waves.', 'blue', 'single', [3,0,3,0,3,3,0,3], .86, .48],
  ['luke', 'Luke Skywalker', 'Jedi Order', 'A bronze neck carries the smooth green current of his second saber.', 'green', 'single', [3,0,0,0,3,2,0,3], .76, .62],
  ['vader', 'Darth Vader', 'Sith', 'A heavy dark shroud gives the crimson field a low, slow pulse.', 'red', 'single', [1,1,0,1,1,0,1,0], .58, .86],
  ['maul', 'Darth Maul', 'Sith', 'Opposing emitters drive two counterrotating red vortices.', 'red', 'double', [1,1,1,1,3,1,0,1], .62, .84, 'red'],
  ['mace', 'Mace Windu', 'Jedi Order', 'Gold fittings frame intertwined violet and white filaments.', 'purple', 'single', [0,3,0,1,3,3,0,3], .83, .74],
  ['dooku', 'Count Dooku', 'Sith', 'An elegant duelist’s current sweeps in long crimson arcs.', 'red', 'single', [0,1,3,0,3,3,0,1], .81, .65],
  ['yoda', 'Yoda', 'Jedi Order', 'A compact shoto concentrates green energy into fast bursts.', 'green', 'shoto', [2,0,0,1,4,3,0,0], .90, .60],
  ['quigon', 'Qui-Gon Jinn', 'Jedi Order', 'A spare hilt carries layered, organic green currents.', 'green', 'single', [2,1,0,0,0,2,1,0], .77, .47],
  ['ahsoka', 'Ahsoka Tano', 'Independent', 'Two white emitters trace separate silver streams.', 'white', 'dual', [3,2,2,0,3,3,0,0], .96, .63, 'white'],
  ['kylo', 'Kylo Ren', 'Knights of Ren', 'An unstable red core throws sparks from its lateral vents.', 'red', 'crossguard', [3,1,3,2,1,1,1,1], .14, .84],
  ['rey', 'Rey Skywalker', 'Jedi', 'A salvaged hilt with radiant golden rings of energy.', 'yellow', 'single', [4,4,4,2,4,4,1,4], .70, .74],
  ['darksaber', 'The Darksaber', 'Mandalore', 'A black core edged in moving white light.', 'black', 'single', [1,3,1,1,0,4,1,0], .47, .86],
  ['cal', 'Cal Kestis', 'Jedi Order', 'A modular staff rebuilt from repurposed components.', 'cyan', 'double', [4,4,0,4,4,4,4,4], .60, .70, 'blue'],
  ['sidious', 'Darth Sidious', 'Sith', 'Crimson energy threaded with violent violet filaments.', 'red', 'single', [3,3,3,3,3,1,3,3], .26, .82],
  ['ventress', 'Asajj Ventress', 'Dark Acolyte', 'Twin emitters send offset red spirals through the tree.', 'red', 'dual', [1,2,3,2,1,4,1,1], .61, .76, 'red'],
].map(([id, name, affiliation, detail, crystal, blade, parts, stability, intensity, secondary]) =>
  ({ id, name, affiliation, detail, crystal, blade, parts, stability, intensity, secondary }));

export function legendarySaber(entry) {
  return normalizeSaber({ ...defaultSaber, ...entry, signature: entry.id, family: entry.parts[0],
    secondary: entry.secondary || 'cyan', secondaryParts: entry.parts.map((part, index) => index === 0 ? (part + 1) % 5 : part),
    settings: { ...defaultSettings, stability: entry.stability, intensity: entry.intensity } });
}
