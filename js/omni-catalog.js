import { alienEffects } from './omnitrix-aliens.js';
import { studioEffect } from './studio-patterns.js';

export const watches = [
  ['OS', 'Classic', 'Prototype', 'c0fa4c'],
  ['AF', 'Alien Force', 'Recalibrated', '31ff86'],
  ['UA', 'Ultimatrix', 'Evolution', '92ff36'],
  ['OV', 'Omniverse', 'Completed', '54fbe1'],
  ['Reboot', 'Reboot', 'Omni upgrades', 'ffb941'],
];

// Each entry describes the light motion, two emitters and an independent detail layer.
const profiles = {
  arctiguana: 'snow 003bff 00eaff rings',
  blitzwolfer: 'sonar 7620ff 00eeff',
  buzzshock: 'circuit 00e138 eaff00 sparkle',
  cannonbolt: 'orbit ffab00 ffffff',
  ditto: 'tiles 05ff52 008aff rings',
  eye_guy: 'beams afff00 ff6300',
  frankenstrike: 'storm 7214ff 00faff',
  snare_oh: 'spiral ff9400 00ff68 twinkle',
  spitter: 'rings 00e9ff 8fff00 snow',
  upchuck: 'flare 58ff00 ff7200',
  way_big: 'beams ff0017 eafaff',
  wildvine: 'curtains 00ee32 94ff00 spiral',
  swampfire: 'flame 00e52f ff5000 sparkle',
  big_chill: 'curtains 0029ff 00e6ff snow',
  brainstorm: 'storm ff5900 00eeff',
  chromastone: 'prism 7100ff ff0084',
  echo_echo: 'sonar 00dbff ffffff',
  goop: 'drip 00c939 b4ff00',
  humungousaur: 'quake ff4a00 ffa600',
  jetray: 'chase ff0011 ffe000 spiral',
  lodestar: 'orbit ffbd00 005aff',
  nanomech: 'circuit 009dff 76ff00 twinkle',
  rath: 'claw ff4e00 ffbc00',
  spidermonkey: 'spiral 003aff 00dfff rings',
  ampfibian: 'storm 002eff 00eeff',
  armodrillo: 'quake ffc000 ff4900',
  chamalien: 'prism 7200ff 00ff9e',
  clockwork: 'clock ff8400 ffd300',
  eatle: 'beams 05ff70 045bff',
  fasttrack: 'chase 003cff 00f7ff rings',
  juryrigg: 'circuit ff1600 ff9200 sparkle',
  nrg: 'flare ff1000 ffb600',
  terraspin: 'sweep 00dfa4 67ff00 spiral',
  ultimate_big_chill: 'curtains ff1500 00aaff snow',
  ultimate_cannonbolt: 'orbit 006cff 00f6ce',
  ultimate_echo_echo: 'sonar 001aff 00fffa',
  ultimate_humungousaur: 'quake 00e740 ff5400',
  ultimate_spidermonkey: 'spiral 8c00ff 00adff sparkle',
  ultimate_swampfire: 'flame 003fff 00ff93 rings',
  ultimate_way_big: 'beams 002aff ff001a',
  ultimate_wildmutt: 'claw ff002b ff8200',
  waterhazard: 'drip ff000c 00adff',
  astrodactyl: 'sweep ff5400 5dff00 rings',
  atomix: 'flare 00ff43 eaff00',
  ball_weevil: 'orbit aaff00 00ff97',
  bloxx: 'blocks ff0200 ffc500',
  bullfrag: 'rings 00ff2e 00a799 spiral',
  crashhopper: 'quake 62ff00 00ff8c',
  feedback: 'storm 0045ff 00ff38',
  gravattack: 'orbit ff2600 8300ff',
  gutrot: 'drip 8000ff a3ff00',
  kickin_hawk: 'claw ee1700 ffdb00',
  mole_stache: 'sweep ff6500 ffd200 twinkle',
  pesky_dust: 'twinkle ff00b6 00dfff spiral',
  shocksquatch: 'storm ffaf00 00afff',
  the_worst: 'glow ffaf00 ff2400 sparkle',
  toepick: 'curtains cfff00 7700ff rings',
  ultimate_albedo: 'prism ff0000 c000ff',
  ultimate_arctiguana: 'snow 003fff 9000ff spiral',
  ultimate_gravattack: 'orbit 8800ff ff00a0',
  ultimate_rath: 'claw ff1200 ff0057',
  walkatrout: 'drip 003aff 00faff',
  whampire: 'beams 7000ff ff0014',
  gax: 'claw 00ffb3 ff001b',
  overflow: 'drip 006aff ff0024',
  shock_rock: 'storm 0060ff 64fffa',
  slapback: 'tiles 20ff00 004aff sparkle',
  surge: 'circuit 8f00ff ff00b6 rings',
  alien_x: 'cosmos 4215ff ffffff',
  gwen: 'prism ff00bd 9c00ff',
  kevin: 'blocks 00e25f 9a00ff',
  ben_10000: 'clock 00ff64 00e7ff',
};

const tau = Math.PI * 2;
const wave = x => .5 + .5 * Math.sin(x);
const band = (x, width) => Math.max(0, 1 - Math.abs(x) / width);
const frac = x => x - Math.floor(x);
const noise = id => frac(Math.sin(id * 12.9898) * 43758.545);
const signatures = {
  sonar: ['Sonic discs', (h, a, t) => {
    const r = Math.hypot(h - .5, .22 * Math.sin(a));
    return [wave(38 * r - t * 4) ** 5, wave(38 * r - t * 4 - 1.6) ** 16];
  }],
  orbit: ['Binary orbit', (h, a, t) => {
    const axis = h - .5 - .28 * Math.sin(a + t);
    return [band(axis, .15) * wave(a - 3 * t) ** 3, band(axis, .09) * wave(a - 3 * t + Math.PI) ** 3];
  }],
  beams: ['Twin rays', (h, a, t) => [wave(2 * a + 3 * h - 3 * t) ** 13, wave(2 * a - 4 * h + 2 * t) ** 19]],
  storm: ['Arc discharge', (h, a, t, n) => {
    const bolt = a * 3 + 2 * t + Math.sin(h * 33 - t * 3) + .48 * Math.sin(h * 77 + 5 * t);
    return [.07 + .5 * wave(12 * h - t * 4 + n) ** 4, wave(bolt) ** 16 * (.3 + .7 * wave(h * 7 - t * 8))];
  }],
  flare: ['Fusion core', (h, a, t) => {
    const distance = Math.abs(h - .5 + .08 * Math.sin(5 * a + t));
    return [.7 * band(distance, .5), band(distance - .52 * wave(t * 2), .095)];
  }],
  prism: ['Prism shift', (h, a, t) => [wave(a * 4 + h * 15 + 2 * t) ** 4, wave(3 * a - h * 13 - t * 3) ** 4]],
  drip: ['Liquid trails', (h, a, t) => {
    const drop = frac(1.5 * h + Math.sin(Math.floor(a * 7) * 13) + 3 * t / tau);
    return [.08 + .65 * (1 - drop) ** 3, band(drop - .07, .065)];
  }],
  quake: ['Seismic wave', (h, a, t) => {
    const rise = h + .055 * Math.sin(7 * a + t);
    return [.55 * (1 - h) * wave(16 * rise - t * 5), band(rise - frac(3 * t / tau) * 1.35 + .16, .115)];
  }],
  clock: ['Time lock', (h, a, t) => [wave(12 * a) ** 12 * (.2 + .5 * wave(h * 9 - t)), wave(a - t * 2) ** 22]],
  claw: ['Triple slash', (h, a, t) => [wave(a * 2 - 3 * t) ** 3 * .7, wave(34 * h + a * 3 + 6 * t) ** 8 * wave(a + t * 2) ** 3]],
  blocks: ['Brick builder', (h, a, t) => {
    const cell = (Math.floor(9 * h) + Math.floor(10 * a / tau) + Math.floor(t * 12 / tau) + 15) % 3;
    return [+(cell === 0), +(cell === 1), +(cell === 2)];
  }],
  cosmos: ['Celestial field', (h, a, t, n) => {
    const arm = wave(a * 2 + h * 14 - t * 2);
    return [.035 + .54 * arm ** 9, wave(t * (1 + Math.floor(n * 3)) + n * 128) ** 32 * n ** 3];
  }],
  fireworks: ['Midnight fireworks', (h, a, t, n) => {
    const age = frac(4 * t / tau);
    const distance = Math.hypot(h - .68, .18 * Math.sin(a * 1.5));
    return [band(h - age * 2, .07) * wave(a) ** 12 * +(age < .34),
      band(distance - (age - .34) * .84, .1) * n, band(distance - (age - .42) * .84, .1) * (1 - n)];
  }],
};

export function lightMix(name, profile, seconds = 8) {
  const [pattern, base, accent, layer = 'none'] = profile.split(' ');
  const colors = [base, accent, '0055ff'];
  if (!signatures[pattern]) return studioEffect({ name, pattern, seconds, layer, strength: 55,
    colors: [base, accent, accent] });
  const [detail, render] = signatures[pattern];
  const emitters = colors.map(hex => hex.match(/../g).map(channel => parseInt(channel, 16)));
  function rgb({ height, azimuth, id }, time) {
    const [a, b, c = 0] = render(height, azimuth, tau * time / seconds, noise(id));
    return emitters[0].map((v, i) => Math.round(Math.max(0, Math.min(255,
      v * a + emitters[1][i] * b + emitters[2][i] * c))));
  }
  return { name, colors, detail, script: 'studio', recipe: { seconds }, rgb,
    preview: (p, time) => rgb(p, time).map(value => Math.floor(value * .28)) };
}

const originals = new Map(alienEffects.map(effect => [effect.id, effect]));
const forms = {
  OS: 'heatblast wildmutt diamondhead xlr8 grey_matter four_arms stinkfly ripjaws upgrade ghostfreak arctiguana blitzwolfer buzzshock cannonbolt ditto eye_guy frankenstrike snare_oh spitter upchuck way_big wildvine'.split(' '),
  AF: 'alien_x big_chill brainstorm chromastone echo_echo goop humungousaur jetray lodestar nanomech rath spidermonkey swampfire'.split(' '),
  UA: 'ultimate_big_chill ultimate_cannonbolt ultimate_echo_echo ultimate_humungousaur ultimate_spidermonkey ultimate_swampfire ultimate_way_big ultimate_wildmutt ampfibian armodrillo chamalien clockwork eatle fasttrack juryrigg nrg terraspin waterhazard'.split(' '),
  OV: 'astrodactyl atomix ball_weevil bloxx bullfrag crashhopper feedback gravattack gutrot kickin_hawk mole_stache pesky_dust shocksquatch the_worst toepick ultimate_albedo ultimate_arctiguana ultimate_gravattack ultimate_rath walkatrout whampire'.split(' '),
  Reboot: 'gax overflow shock_rock slapback surge omni_enhanced_cannonbolt omni_enhanced_diamondhead omni_enhanced_four_arms omni_enhanced_grey_matter omni_enhanced_heatblast omni_enhanced_overflow omni_enhanced_stinkfly omni_enhanced_wildvine omni_enhanced_xlr8 omni_kix_cannonbolt omni_kix_diamondhead omni_kix_four_arms omni_kix_heatblast omni_kix_humungousaur omni_kix_jetray omni_kix_rath omni_kix_shock_rock omni_kix_slapback omni_kix_xlr8 omni_naut_heatblast omni_naut_humungousaur omni_naut_jetray omni_naut_shock_rock'.split(' '),
};

const names = { kickin_hawk: 'Kickin’ Hawk', waterhazard: 'Water Hazard', snare_oh: 'Snare-Oh',
  mole_stache: 'Mole-Stache', nrg: 'NRG', xlr8: 'XLR8', gwen: 'Gwen Tennyson', kevin: 'Kevin 11', ben_10000: 'Ben 10,000' };

const dialogue = new Set(`snare_oh frankenstrike upchuck swampfire echo_echo humungousaur jetray big_chill chromastone brainstorm
spidermonkey goop alien_x lodestar nanomech waterhazard ampfibian armodrillo terraspin nrg fasttrack
chamalien shocksquatch eatle clockwork juryrigg bloxx walkatrout pesky_dust mole_stache kickin_hawk
astrodactyl bullfrag atomix gutrot`.split(/\s+/));
const recorded = new Set([...forms.OS, ...forms.AF, ...forms.UA, ...forms.OV].filter(id => !id.startsWith('ultimate_')));

// External viewing links for the forms missing from the private compilation.
const references = {
  gax: 'wcezzPjZEEE&t=62s', overflow: 'zo_cvxaDEGA', shock_rock: '8QGBbCoBgFg',
  slapback: 'klw_cSoILhM', surge: 'nYDpUnn8iAM',
  enhanced: 'jWtQMgGnQ-E', kix: 'gfohbko7Qko', naut: 'rSIIarCmPDQ',
};

function entry(id, watch) {
  const variant = id.match(/^omni_(enhanced|naut|kix)_(.*)$/);
  const base = variant ? variant[2] : id;
  const name = (variant ? { enhanced: 'Omni-Enhanced ', naut: 'Omni-Naut ', kix: 'Omni-Kix ' }[variant[1]] : '') +
    (names[base] || base.split('_').map(word => word[0].toUpperCase() + word.slice(1)).join(' '));
  let effect = originals.get(id);
  if (!effect) {
    let profile = profiles[id];
    if (variant) {
      const primary = originals.get(base)?.colors[1] || profiles[base].split(' ')[1];
      const mode = { enhanced: 'circuit', kix: 'tiles', naut: 'chase' }[variant[1]];
      profile = mode + ' ' + primary + ' ' + { enhanced: '00eaff sparkle', kix: 'ffad00 rings', naut: 'dceaff spiral' }[variant[1]];
    }
    effect = lightMix(name, profile, variant ? 4 : 8);
  }
  const source = base.replace(/^ultimate_/, '');
  const film = recorded.has(source) ? source : null;
  const voice = source === 'rath' || originals.has(source) ? source : null;
  const reference = id.startsWith('ultimate_') ? (watch === 'OV' ? 'syF6mu1xAGI' : 'C6Pc24-UKz8') :
    references[variant ? variant[1] : id];
  const link = reference ? 'https://www.youtube.com/watch?v=' + reference : null;
  return { id, watch, name: effect.name, effect, voice, film, link, line: dialogue.has(source) ? source : null };
}
export const signals = Object.entries(forms).flatMap(([watch, ids]) => ids.map(id => entry(id, watch)));
export const secrets = ['gwen', 'kevin', 'ben_10000'].map(id => entry(id, 'Vault'));
