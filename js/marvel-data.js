const catalog = new URL('../assets/marvel/registry.json', import.meta.url);
let request;
export const media = (name, suffix = '.webp') => new URL(name + suffix, catalog).href;
const tau = Math.PI * 2;
const wave = phase => .5 + .5 * Math.sin(phase);
const band = (value, center, width) => Math.max(0, 1 - Math.abs(value - center) / width);
const seconds = 7.2;

// The hardware uses the full-resolution map and renderer. These fields keep the same motion
// cues in the disconnected preview and when a live frame is still in transit.
const samples = {
  reactor: (h, a, r, t) => [wave(a * 3 + h * 10 - t * 2), band(Math.hypot(r, h - .48), wave(t * 2) * .45, .18)],
  shield: (h, a, r, t) => [band(Math.sin(a - t) * r, 0, .18), band(Math.hypot(h - .5, r - .24 * Math.cos(t)), .33, .12)],
  lightning: (h, a, r, t) => [wave(a * 3 + h * 18 + t) ** 7, wave(a * 4 + h * 21 - t * 3) ** 8 * wave(t * 3)],
  impact: (h, a, r, t) => [wave(a * 3 + h * 7 - t), band(Math.hypot(h, r), (t % Math.PI) / 2.65, .22)],
  stealth: (h, a, r, t) => [band(Math.cos(a - t) * r, .22 * Math.sin(t), .11), wave(a * 3 + h * 18 + t) ** 7 * wave(t * 4) ** 5],
  arrows: (h, a, r, t) => [wave(a * 2 + h * 11 - t * 3) ** 8, band(h, wave(t * 3), .16) * wave(a * 2 - t * 3)],
  hex: (h, a, r, t) => [wave(a * 6 + h * 14 + Math.sin(h * 8 - t) * 3) ** 4, band(Math.hypot(r, h - .5), wave(t) * .65, .16)],
  phase: (h, a, r, t) => [wave(h * 12 + t * 3) ** 3 * (1 - wave(t) ** 4), band(h, .77, .13) * wave(a - t) ** 6],
  tracers: (h, a, r, t) => [wave(a * 2 + h * 26 + t * 4) ** 7, band(h, .29, .24) * wave(a - t) ** 4 * wave(t * 4)],
  web: (h, a, r, t) => [wave(a * 2 + t), wave(a * 5 + h * 13 - t) ** 9 * band(h, (t % tau) / tau, .31)],
  portal: (h, a, r, t) => [band(r * Math.sin(a - t) + (h - .55) * .38, 0, .14), band(Math.hypot(h - .55, r * Math.cos(a - t)), .35, .11)],
  kinetic: (h, a, r, t) => [wave(t * 2) * wave(a * 5 + h * 12) ** 3, band(Math.hypot(r, h - .55), (t % Math.PI) / 4, .16)],
  binary: (h, a, r, t) => [wave(a * 2 + h * 12 - t * 3) ** 4, band(r, 0, .35) * band(h, (t * 2 % tau) / tau, .35)],
  scale: (h, a, r, t) => [band(Math.hypot(r, h - .47), wave(t * 2) ** 2 * .53, .22), band(Math.hypot(r, h - .47), wave(t * 2) ** 2 * .67, .1)],
  wings: (h, a, r, t) => [wave(a * 2 + t * 4) ** 4 * band(h, .5 + .25 * Math.sin(t), .24), wave(a - t * 2) ** 8 * wave(t * 6)],
  rings: (h, a, r, t) => [wave(h * 10 * tau - 3 * t + Math.sin(a + t) * 6) ** 4, wave(h * 8 * tau - 3 * t) ** 7],
  crescent: (h, a, r, t) => [wave(a - t) ** 7, band(Math.hypot(h - .55, r * Math.cos(a - t)), .39, .12) * wave(a - t)],
  frost: (h, a, r, t) => [band(h, .48 + .3 * Math.sin(t), .22) * wave(a - t * 2) ** 3, band(h, .36, .23) * wave(a + t) ** 4 * wave(t * 3)],
  dual: (h, a, r, t) => [wave(a + h * 5 + t) ** 5 * wave(t * 4), wave(a + h * 5 + t + Math.PI) ** 6 * wave(t * 4 + Math.PI)],
  blade: (h, a, r, t) => [band(r * Math.cos(a - t) + h * .5, .14, .14), band(r * Math.sin(a - t) - h * .5, -.14, .11)],
  scatter: (h, a, r, t) => [wave(a * 6 + h * 13 + t * 5) ** 7, wave(a * 23 - h * 41 - t * 4) ** 12],
  growth: (h, a, r, t) => [wave(a * 5 + Math.sin(h * 16)) ** 5 * Math.max(0, .85 - h), band(h, .53 + .35 * Math.sin(t), .18) * wave(a * 5 + Math.sin(h * 16)) ** 6],
  duel: (h, a, r, t) => [band(Math.hypot(h - .3, r * Math.cos(a) - .5), wave(t * 2), .18), band(Math.hypot(h - .3, r * Math.cos(a) + .5), wave(t * 2 + Math.PI), .18)],
  empathy: (h, a, r, t) => [band(h + r * Math.cos(a) * Math.sin(t), .54, .4), band(h - r * Math.cos(a) * Math.sin(t), .54, .26) * wave(t * 2)],
  elastic: (h, a, r, t) => [wave(a + (h - .5) * Math.sin(t * 2) * 10 - t) ** 7, band(h, .5 + .30 * Math.sin(t * 2), .12)],
  cloak: (h, a, r, t) => [band(Math.hypot(r, h - .53), .23 + .20 * wave(t), .15), band(Math.hypot(r, h - .53), .32 + .20 * wave(t), .08)],
  flame: (h, a, r, t) => [wave(a * 4 + h * 15 - t * 4) ** 3, wave(a * 9 + 18 * h - t * 5) ** 7 * (1 - .4 * h)],
  tectonic: (h, a, r, t) => [wave(Math.floor(h * 16) + Math.floor(a * 5) - t * 2), wave(a * 4 + h * 15) ** 5 * band(Math.hypot(h, r), wave(t * 2), .2)],
  stones: (h, a, r, t) => [wave(h * 7 + a * 3 - 2 * t) ** 3, band(Math.hypot(r, h - .48), .32 * wave(t), .18)],
  network: (h, a, r, t) => [wave(h * 17 + t * 4) ** 4, wave(h * 17 + t * 4) ** 5 * wave(a * 8) ** 7],
  mirage: (h, a, r, t) => [band(Math.abs(r * Math.cos(a - t)), .12 + .23 * wave(t * 2), .13), band(r * Math.cos(a - t), 0, .1) * wave(t * 2 + Math.PI)],
  spires: (h, a, r, t) => [wave(a * 6 + h * 11 + t) ** 8, wave(a * 6 + h * 11 + t) ** 9 * wave(t * 3 - h * 7)],
  vortex: (h, a, r, t) => [wave(a * 4 + h * 13 + t * 3) ** 5, band(r, .13 + .22 * h, .14) * band(h, .65, .39)],
  illusion: (h, a, r, t) => [wave(r * Math.cos(a) * 30 + t * 3) ** 3 * wave(h * 22 - t * 2), wave(r * Math.sin(a) * 29 - t * 3) ** 5],
  predator: (h, a, r, t) => [wave(a * 3 - h * 8 + t) ** 6, band(Math.hypot(h - .34, r + .17 * Math.cos(a)), .85 * wave(t * 2), .15)],
  drain: (h, a, r, t) => [wave(a * 5 - h * 14 + 3 * t) ** 3 * band(r, (.7 - (t % Math.PI) / 4.5), .27), band(Math.hypot(r, h - .48), .16, .2) * wave(t * 2)],
  time: (h, a, r, t) => [wave(h * 22 + r * Math.sin(a) * 6 + Math.sin(t) * 4) ** 6, wave(h * 11 - r * Math.cos(a) * 9 - Math.sin(t) * 4) ** 8],
  consume: (h, a, r, t) => [band(Math.hypot(r, h - .5), .38 + .10 * wave(t), .23), band(Math.abs(r * Math.cos(a)), .16 + .48 * Math.max(0, h - .48), .15) * band(h, .72, .34)],
  hijack: (h, a, r, t) => [wave(h * 27 + a * 7 + t * 5) ** 8, wave(a * 6 - h * 17 + t * 7) ** 8],
  jarvis: (h, a, r, t) => [wave(a * 2 - t + h * 9) ** 3, band(h, wave(t * 1.5), .17)],
  pegasus: (h, a, r, t) => [wave(h * 22 - a * 3 - t * 4) ** 6, band(Math.hypot(r, h - .5), wave(t) * .64, .11)],
  hydra: (h, a, r, t) => [wave(a * 3 + h * 14 + t * 2) ** 6, band(h, 1 - (t % Math.PI) / Math.PI, .12)],
  herbie: (h, a, r, t) => [wave(a * 2 - t * 3) ** 5 * band(h, .32, .35), band(h, .55 + .21 * Math.sin(t), .12) * wave(a - t) ** 4],
  claws: (h, a, r, t) => {
    const slant = r * Math.cos(a) + h * .86 - .67 * Math.sin(t);
    return [band(slant, .31, .38), Math.max(band(slant, .13, .08), band(slant, .30, .08), band(slant, .47, .08))];
  },
};

function coordinates(point) {
  const { phase, height } = point;
  return [height, phase, Math.hypot(point.x, point.z) * 1.9];
}

function colorField([body, primary, peak], diffuse, emission) {
  return primary.map((channel, index) =>
    (.19 * body[index] + (.9 * channel - .19 * body[index]) * diffuse) * .48 * (1 - emission) + peak[index] * .52 * emission);
}

function darkest(point) {
  const [y, , radius] = coordinates(point);
  const dust = Math.sin(point.x * 45 + y * 21 + point.z * 42) + .66 * Math.cos(point.x * 88 - y * 33 + point.z * 47);
  return dust < radius * .15;
}

function effect(name, script, colors, style, detail) {
  const sample = samples[style];
  return {
    name, script, colors, style, detail, requiresUpdatedPi: true,
    preview(point, elapsed, palette) {
      return colorField(palette, ...sample(...coordinates(point), elapsed * tau / seconds));
    },
  };
}

export function loadMarvel() {
  if (!request) request = Promise.all([fetch(catalog).then(response => {
    if (!response.ok) throw Error('Database unavailable');
    return response.json();
  }), fetch(media('recordings', '.json')).then(response => response.ok ? response.json() : {}).catch(() => ({}))])
    .then(([data, recordings]) => {
    const subjects = data.subjects.map(([id, name, identity, group, origin, threat, intel, signature, colors, style], index) => ({
      ...effect(name, 'marvel_' + id.replace(/-/g, '_'), colors, style, signature),
      id, identity, group, origin, threat, intel, signature, recording: recordings[id],
      file: 'ENH–' + String(index + 1).padStart(3, '0'),
    }));
    const byId = new Map(subjects.map(subject => [subject.id, subject]));
    const team = data.assembly.map(id => byId.get(id));
    const teamPalettes = team.map(subject => subject.colors.map(color =>
      [0, 2, 4].map(index => parseInt(color.slice(index, index + 2), 16))));
    const snapAt = data.stoneBeat * 6 + .35;
    const restoreAt = 1.95;
    const thanos = byId.get('thanos');
    const hulk = byId.get('hulk');
    const snap = {
      ...thanos, script: 'marvel_snap',
      preview(point, time, colors) {
        if (time < snapAt) {
          const [height, angle, radius] = coordinates(point);
          return data.stones.reduce((best, [, hex], index) => {
            const charged = Math.min(1, Math.max(0, (time - index * data.stoneBeat) * 3));
            const power = band(Math.hypot(radius * Math.cos(angle - index * tau / 6) - .31, height - .32 - index * .09), 0, .35) * charged;
            return power > best[3] ? [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16) * power * .55).concat(power) : best;
          }, [8, 3, 18, 0]).slice(0, 3);
        }
        const fade = darkest(point) ? Math.max(0, 1 - (time - snapAt) * 2 + .42 * wave(point.height * 35 + point.phase * 6)) : 1;
        return thanos.preview(point, time, colors).map(channel => channel * fade);
      },
    };
    const restore = {
      ...hulk, script: 'marvel_restore',
      preview(point, time, colors) {
        const fade = darkest(point) ? Math.max(0, Math.min(1, (time - restoreAt) * 2 - .28 * wave(point.height * 31))) : 1;
        return hulk.preview(point, time, colors).map(channel => channel * fade);
      },
    };
    const assembly = {
      ...effect('Avengers Assemble', 'marvel_assemble', ['162149', '467ed9', 'eafaff'], 'reactor', 'Six signatures moving in formation.'),
      preview(point, time, palette) {
        const linked = data.beat * team.length;
        const release = time - linked - data.assemblyImpact;
        const distance = Math.hypot(point.x, point.z, point.height - .49);
        const scale = (value, duration) => Math.min(1, Math.max(0, value / duration));
        const collapse = time < linked ? 0 : (1 - scale(release, 1.6)) * scale(time - linked, data.assemblyImpact);
        const shell = release < 0 ? 0 : band(distance, release * .44, .18);
        const core = band(distance, .51 * (1 - collapse), .13) * collapse;
        const result = palette[2].map(color => color * (.55 * shell + .64 * core));
        for (const [index, subject] of team.entries()) {
          const age = time - index * data.beat;
          const pulse = release < data.assemblyRelease ? Math.max(.18, 1 - age / data.beat) :
            .16 + .53 * wave(release * (.85 + index * .17) + index * 2.4) ** 7;
          const strength = scale(age, .42) * pulse * (1 - collapse * .83);
          const colors = subject.preview(point, Math.max(0, age), teamPalettes[index]);
          colors.forEach((value, channel) => {
            result[channel] = Math.min(255, result[channel] + strength * value);
          });
        }
        return result;
      },
    };
    return { ...data, subjects, byId, team, assembly, snap, restore, snapAt, restoreAt, recordings };
  }).catch(error => {
    request = undefined;
    throw error;
  });
  return request;
}

export function marvelCommand(effect, scope, masked) {
  const query = new URLSearchParams({ script: effect.script, marvel_scope: scope });
  if (masked) query.set('marvel_mask', '1');
  return {
    ...effect, marvelScope: scope, path: '/run_script?' + query,
    preview: masked ? (point, ...args) => darkest(point) ? [0, 0, 0] : effect.preview(point, ...args) : effect.preview,
  };
}
