export function gatheringAudio() {
  let context, bus, low, high, humGain, workshopGain, musicGain, effectsGain, noise;
  let enabled = true;
  let volumes = { master: .65, music: .22, ambient: .33, effects: .62, hum: .58 };
  let ambience = false;
  const cues = {
    move: [660, 305, .14, .30], crystal: [620, 970, .34, .24], confirm: [210, 810, .72, .42],
    part: [1280, 335, .26, .47], lock: [124, 480, .46, .69], build: [65, 135, 1, .52], rise: [135, 772, 1.45, .38],
    ignite: [125, 1260, .63, .68], retract: [850, 72, .61, .62], clash: [1650, 248, .59, .77], block: [1045, 295, .4, .60],
    push: [92, 37, .55, .48], pull: [185, 680, .62, .54], lightning: [2350, 870, .58, .74],
    heal: [400, 1008, .68, .24], stasis: [570, 103, .72, .28], choke: [153, 45, .79, .42],
    repulse: [132, 39, .66, .64], meditation: [156, 314, 1.2, .18], victory: [520, 1180, .83, .48],
  };

  function configure(values = {}) {
    for (const key of Object.keys(volumes)) if (Number.isFinite(values[key])) volumes[key] = Math.min(1, Math.max(0, values[key]));
    if (!context) return;
    const t = context.currentTime;
    bus.gain.setTargetAtTime(enabled ? volumes.master * .7 : 0, t, .1);
    workshopGain.gain.setTargetAtTime(ambience ? .105 * volumes.ambient : 0, t, .22);
    musicGain.gain.setTargetAtTime(ambience ? .06 * volumes.music : 0, t, .22);
    effectsGain.gain.setTargetAtTime(volumes.effects, t, .09);
  }

  function unlock() {
    if (!enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        bus = context.createGain();
        bus.gain.value = 0;
        const limiter = context.createDynamicsCompressor();
        limiter.threshold.value = -18;
        limiter.ratio.value = 10;
        bus.connect(limiter).connect(context.destination);
        workshopGain = context.createGain();
        effectsGain = context.createGain();
        musicGain = context.createGain();
        for (const gain of [workshopGain, musicGain, effectsGain]) { gain.gain.value = 0; gain.connect(bus); }
        humGain = context.createGain();
        humGain.gain.value = 0;
        humGain.connect(bus);
        low = context.createOscillator();
        low.type = 'triangle';
        low.frequency.value = 52;
        high = context.createOscillator();
        high.type = 'sine';
        high.frequency.value = 104;
        for (const oscillator of [low, high]) {
          oscillator.connect(humGain);
          oscillator.start();
        }
        noise = context.createBuffer(1, Math.floor(context.sampleRate * 2.1), context.sampleRate);
        const values = noise.getChannelData(0);
        for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
        const wind = context.createBufferSource();
        const lowpass = context.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 190;
        wind.buffer = noise;
        wind.loop = true;
        wind.connect(lowpass).connect(workshopGain);
        wind.start();
        for (const frequency of [49, 73.42, 98.2]) {
          const oscillator = context.createOscillator();
          oscillator.frequency.value = frequency;
          oscillator.connect(musicGain);
          oscillator.start();
        }
        configure();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    } catch {
      enabled = false;
    }
  }

  function hum(on, energy = 0, pitch = 0) {
    if (!humGain) return;
    const now = context.currentTime;
    low.frequency.setTargetAtTime(50 + pitch * 3 + energy * 34, now, .085);
    high.frequency.setTargetAtTime(103 + pitch * 6 + energy * 67, now, .09);
    humGain.gain.setTargetAtTime(on && enabled ? (.088 + .057 * energy) * volumes.hum : 0, now, .095);
  }

  function cue(kind, strength = .7, pitch = 0) {
    if (!enabled || !noise) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const [start, finish, length, level] = cues[kind] || [530 + 820 * strength, 110 + 82 * strength, .20 + strength * .29, .47];
    const variation = .9 + Math.random() * .2 + .024 * pitch;
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = ['block', 'clash', 'crystal', 'part'].includes(kind) ? 3.5 : .75;
    filter.frequency.setValueAtTime(start * variation, now);
    filter.frequency.exponentialRampToValueAtTime(finish * variation, now + length);
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.exponentialRampToValueAtTime(level * (.45 + strength * .55), now + Math.min(.08, length * .3));
    envelope.gain.exponentialRampToValueAtTime(.001, now + length);
    source.connect(filter).connect(envelope).connect(effectsGain);
    source.start(now);
    source.stop(now + length);
    if (['crystal', 'confirm', 'rise', 'heal', 'meditation', 'victory'].includes(kind)) {
      const bell = context.createOscillator(), fade = context.createGain();
      bell.frequency.setValueAtTime(start * variation, now);
      bell.frequency.exponentialRampToValueAtTime(finish * variation, now + length);
      fade.gain.setValueAtTime(.001, now);
      fade.gain.exponentialRampToValueAtTime(.13, now + .055);
      fade.gain.exponentialRampToValueAtTime(.001, now + length);
      bell.connect(fade).connect(effectsGain);
      bell.start(now);
      bell.stop(now + length);
    }
  }

  return { unlock, hum, cue, configure, ambient(on) { ambience = on; configure(); },
    enable(value) { enabled = value; configure(); if (!value) hum(false); } };
}
