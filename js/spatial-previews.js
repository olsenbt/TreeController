const TAU = Math.PI * 2;
const fract = value => value - Math.floor(value);
const difference = (angle, heading) => TAU * (fract((angle - heading) / TAU + .5) - .5);
const mix = (low, high, amount) => low.map((channel, index) => .39 * (channel + (high[index] - channel) * amount));

export const spatialPreviews = new Map(Object.entries({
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
