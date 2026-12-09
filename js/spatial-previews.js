const TAU = Math.PI * 2;
const fract = value => value - Math.floor(value);
const difference = (angle, heading) => TAU * (fract((angle - heading) / TAU + .5) - .5);
const mix = (low, high, amount) => low.map((channel, index) => .39 * (channel + (high[index] - channel) * amount));
const neon = [[255, 8, 84], [255, 77, 4], [249, 255, 11], [23, 255, 38], [7, 248, 255], [28, 72, 255], [173, 24, 255]];
const unit = value => Math.max(0, Math.min(1, value));
const wave = phase => .5 + .5 * Math.sin(phase);

export const spatialPreviews = new Map(Object.entries({
  neon_sign({ x, z, height }, elapsed) {
    const time = elapsed % 144;
    const turn = TAU * time / 18;
    const place = 7 * (height + time / 18) + .14 * Math.sin(9 * x + 5 * height - turn) +
      .05 * Math.sin(8 * z - 4 * x + turn * 2);
    const index = Math.floor(place);
    const tube = (index + neon.length) % neon.length;
    const distance = Math.abs(place - index - .5);
    const core = unit(1 - distance / .19) ** .55;
    const halo = unit(1 - distance / .42) ** 1.7;
    const age = time - (tube === 3 ? 52 : tube === 1 ? 116 : Infinity);
    const dim = age >= 0 && age < .78 ? 1 - .87 * Math.sin(Math.PI * age / .78) ** 2 * Math.cos(24 * age) ** 2 : 1;
    return neon[tube].map(channel => .28 * channel * (.62 * core + .38 * halo) * dim);
  },
  santas_jacket({ id, x, y, z, height, phase }, time) {
    const turn = TAU * time / 90;
    const angle = difference(phase, Math.PI / 2);
    const belt = height >= .35 && height < .45;
    const edge = Math.max(Math.abs(angle) / .68, Math.abs(height - .4) / .047);
    const buckle = belt && edge > .69 && Math.abs(angle) < .81 && Math.abs(height - .4) < .055;
    const button = Math.abs(angle) < .24 && [.52, .63, .74].some(level => Math.abs(height - level) < .031);
    if (buckle || button) {
      const age = fract((time - 20) / 30) * 30;
      const shine = unit(1 - Math.abs(-.72 + age * .59 - (angle * .39 + height - .51)) / .185);
      return mix([175, 110, 17], [185, 168, 110], Math.min(.85, shine) ** 2);
    }
    if (belt) return [2, 1, 1];
    const nap = 17 * z - 9 * x - 8 * y;
    if (height < .15 || height >= .85) {
      const soft = .60 + .26 * wave(nap) + .14 * wave((id * 73 % 137) / 137 * TAU + turn * (3 + id % 4));
      return [255, 229, 188].map(channel => .28 * channel * soft);
    }
    const velvet = wave(11 * x + 7 * z + 13 * y + .53 * Math.sin(nap + turn * 3) + .22 * Math.sin(turn * 5 + nap));
    return mix([46, 1, 10], [129, 5, 21], velvet ** 1.34);
  },
  koi_pond({ height, phase }, t, colors) {
    const turn = TAU * t / 12;
    const water = (.5 + .5 * Math.cos(height * 20 + 3 * phase - 3 * turn)) ** 3;
    for (const [heading, depth, color] of [[turn, .53 + .24 * Math.sin(turn), colors[2]],
                                         [Math.PI - turn, .51 + .25 * Math.cos(turn), colors[3]]]) {
      const tail = difference(phase, heading);
      const bend = height - depth - .1 * Math.sin(tail * 3 + turn);
      const body = 1 - (tail / .67) ** 2 - (bend / .18) ** 2;
      if (body > 0) return mix(colors[1], color, body);
    }
    return mix(colors[0], colors[1], water);
  },
  jellyfish({ height, phase }, t, colors) {
    let bell = 0, trail = 0;
    for (const offset of [0, .5]) {
      const age = fract(t / 10 + offset);
      const fade = Math.min(1, age * 7, (1 - age) * 6);
      const below = .22 + age * .81 - height;
      const across = difference(phase, TAU * (offset + .14 * Math.sin(TAU * (age + offset))));
      const dome = Math.abs(below - .20 * (across / .82) ** 2);
      bell = Math.max(bell, fade * Math.max(0, 1 - dome * 8) * Math.max(0, 1 - Math.abs(across) / .82));
      const wave = across + .19 * Math.sin(below * 15 + t * TAU * .3);
      if (below > .06 && below < .53 && Math.abs(wave) < .66) {
        trail = Math.max(trail, fade * (1 - below / .55) * Math.max(0, 1 - .4 * Math.abs(fract(wave / .4 + .5) - .5) * 6));
      }
    }
    return bell > .04 ? mix(colors[0], colors[1], bell) : mix(colors[0], colors[2], trail);
  },
  solar_eclipse({ x, y, z }, t, colors) {
    const turn = TAU * t / 14;
    const across = (1.2 * x - .66) * Math.cos(turn) + 1.2 * z * Math.sin(turn);
    const vertical = y - .15 - .11 * Math.sin(turn);
    const edge = .21 + .024 * Math.cos(5 * Math.atan2(vertical, across) + turn * 2);
    const distance = Math.hypot(across, vertical) - edge;
    return distance < -.04 ? mix(colors[2], colors[2], 1) : mix(colors[0], colors[1], Math.max(0, 1 - Math.abs(distance) / .125) ** 2);
  },
  pinball({ x, y, z }, t, colors) {
    let brightest = 0, target = colors[0];
    for (let ball = 0; ball < 2; ball++) {
      for (const [delay, weight] of [[0, 1], [.28, .57], [.57, .28]]) {
        const phase = TAU * t / 8 + ball * Math.PI - delay;
        const dx = x - .30 * Math.cos(phase * 2);
        const dy = y + .39 - .78 * Math.abs(Math.cos(phase * 1.5));
        const dz = z - .30 * Math.sin(phase * 2);
        const strength = weight * Math.max(0, 1 - (dx * dx + dy * dy + dz * dz) / .073) ** 2;
        if (strength > brightest) {
          brightest = strength;
          target = colors[ball + 1];
        }
      }
    }
    return mix(colors[0], target, brightest);
  },
  gingerbread_village({ height, phase }, t, colors) {
    const row = Math.min(2, Math.floor(height * 3));
    const sector = fract(phase / TAU + row / 12) * 6;
    const x = Math.abs((fract(sector) - .5) * 2);
    const y = height * 3 - row;
    if (Math.abs(y - (.84 - .28 * x)) < .105) return mix(colors[0], colors[2], 1);
    const house = Math.floor(sector) + row * 6;
    const flicker = .68 + .24 * Math.sin(t * TAU / 9 * (3 + house % 3) + house * 1.74);
    return mix(colors[0], colors[1], x > .17 && x < .76 && y > .20 && y < .59 ? flicker : 0);
  },
  lighthouse({ height, phase }, t, colors) {
    const turn = TAU * t / 8;
    const mist = .5 + .5 * Math.sin(3 * phase + height * 18 + 2 * turn);
    const focus = Math.max(0, (Math.cos(phase - turn + .37 * (height - .5)) - .75) * 4) ** 2;
    const light = Math.max(focus, Math.max(0, (height - .83) / .17) * (.5 + .5 * mist));
    return light > .09 ? mix(colors[1], colors[2], Math.min(1, light)) : mix(colors[0], colors[1], mist);
  },
  neon_equalizer({ height, phase }, t, colors) {
    const turn = TAU * t / 8;
    const bar = Math.floor(fract(phase / TAU) * 8);
    const level = .14 + .76 * (.5 + .5 * Math.sin(turn * 4 + bar * 1.3)) ** 2 * (.60 + .40 * Math.cos(turn + bar * .66) ** 2);
    const gap = level - height;
    if (gap > -.045 && gap < .065) return [92, 98, 100];
    return mix([6, 4, 24], colors[bar % 4], gap >= .065 ? (height % .16 < .125 ? .83 : .21) : 0);
  },
}));
