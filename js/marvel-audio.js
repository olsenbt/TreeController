import { media } from './marvel-data.js';

const profiles = {
  reactor: ['machine', 135, 740], shield: ['metal', 440, 810], lightning: ['rumble', 59, 29],
  impact: ['roar', 84, 36], stealth: ['zap', 416, 180], arrows: ['sweep', 880, 345],
  hex: ['spell', 163, 79], phase: ['machine', 420, 1400], tracers: ['zap', 175, 87],
  web: ['sweep', 1600, 140], portal: ['spell', 294, 860], kinetic: ['rumble', 103, 43],
  binary: ['machine', 280, 1220], scale: ['bounce', 225, 980], wings: ['buzz', 215, 420],
  rings: ['metal', 392, 705], crescent: ['metal', 622, 195], frost: ['spell', 470, 205],
  dual: ['zap', 227, 72], blade: ['sweep', 790, 260], scatter: ['zap', 123, 65],
  growth: ['creak', 78, 170], duel: ['rumble', 167, 88], empathy: ['spell', 227, 340],
  elastic: ['bounce', 400, 115], cloak: ['spell', 900, 1800], flame: ['fire', 360, 1100],
  tectonic: ['rumble', 80, 24], stones: ['machine', 117, 246], network: ['buzz', 185, 138],
  mirage: ['spell', 182, 540], spires: ['creak', 128, 278], vortex: ['roar', 116, 48],
  illusion: ['buzz', 530, 153], predator: ['roar', 153, 68], drain: ['spell', 455, 167],
  time: ['bounce', 282, 510], consume: ['rumble', 94, 22], hijack: ['glitch', 600, 285],
  claws: ['metal', 810, 350],
};

export function createMarvelAudio() {
  let context, voice, noise, snap;

  function prime() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!context) {
      try {
        context = new Audio();
      } catch {
        return;
      }
      noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
      const channel = noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
      fetch(media('snap', '.mp3')).then(response => {
        if (!response.ok) throw Error('Cue unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).then(buffer => { snap = buffer; }).catch(() => {});
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function stop() {
    if (!voice) return;
    const output = voice;
    const now = context.currentTime;
    output.gain.setTargetAtTime(.0001, now, .022);
    setTimeout(() => output.disconnect(), 105);
    voice = undefined;
  }

  function tail(duration) {
    const output = voice;
    setTimeout(() => {
      if (voice === output) stop();
    }, (duration + .1) * 1000);
  }

  function start() {
    if (!context || context.state !== 'running') return false;
    stop();
    voice = context.createGain();
    voice.gain.value = .52;
    voice.connect(context.destination);
    return true;
  }

  function envelope(duration, level, delay = 0, attack = .014) {
    const now = context.currentTime + delay;
    const amp = context.createGain();
    amp.gain.setValueAtTime(.0001, now);
    amp.gain.exponentialRampToValueAtTime(level, now + attack);
    amp.gain.exponentialRampToValueAtTime(.0001, now + duration);
    amp.connect(voice);
    return [amp, now];
  }

  function tone(from, to, duration, level, type = 'sine', delay = 0) {
    const oscillator = context.createOscillator();
    const [amp, now] = envelope(duration, level, delay);
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(to, now + duration * .88);
    oscillator.connect(amp);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function air(from, to, duration, level, delay = 0, q = 1, attack = .014) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const [amp, now] = envelope(duration, level, delay, attack);
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + duration);
    source.connect(filter).connect(amp);
    source.start(now, 0);
    source.stop(now + duration);
  }

  function cue(style) {
    if (!start()) return;
    const [instrument, low, high] = profiles[style] || ['machine', 285, 590];
    switch (instrument) {
      case 'machine':
        tone(low, high, .78, .22, 'triangle');
        tone(low * 2, high * 2, .49, .06, 'sine', .22);
        air(high * 2, low * 2, .7, .38, .65, 2);
        break;
      case 'metal':
        for (const [index, ratio] of [1, 1.42, 2.03].entries()) {
          tone(low * ratio, high * ratio, .95 - index * .19, .18 / (index + 1), 'triangle', index * .12);
          air(2500, 780, .34, .26, .03 + index * .12, 2);
        }
        break;
      case 'rumble':
      case 'roar':
        air(instrument === 'rumble' ? 940 : 290, high * 3, 1.26, .65, 0, .6, .06);
        tone(low, high, 1.16, .31, instrument === 'rumble' ? 'sine' : 'sawtooth', .07);
        break;
      case 'zap':
      case 'glitch':
        for (let index = 0; index < 3; index++) {
          tone(low * (index + 1), high, .33, .16, index % 2 ? 'square' : 'triangle', index * .12);
          air(2000, 460, .42, .28, index * .13);
        }
        if (instrument === 'glitch') tone(760, 980, .34, .10, 'square', .73);
        break;
      case 'sweep':
        air(low * 2, high, .69, .62, 0, 2);
        tone(low, high, .35, .10, 'triangle', .04);
        air(1480, 380, .33, .28, .40, 1);
        break;
      case 'spell':
        for (const [index, ratio] of [1, 1.498, 2, 2.246].entries()) {
          tone(low * ratio, high * ratio, 1.24, .20 / (index + 1), 'sine', index * .073);
        }
        air(1000, 2550, 1.15, .27, .03, 1, .15);
        break;
      case 'bounce':
      case 'buzz':
        tone(low, high, .39, .19, 'triangle');
        tone(high, low * .7, .55, .19, instrument === 'buzz' ? 'sawtooth' : 'sine', .19);
        tone(low * 1.2, high * 1.09, .38, .15, 'triangle', .61);
        break;
      case 'creak':
      case 'fire':
        air(low, high, 1.12, .77, 0, instrument === 'fire' ? .66 : 3, .14);
        air(high * 3, low * 2, .73, .37, .31, 1.45);
        tone(low, high * .8, .85, .11, 'triangle', .2);
        break;
    }
    tail(1.55);
  }

  function stone(index) {
    if (!start()) return;
    const pitch = [220, 277, 330, 415, 494, 620][index];
    tone(pitch, pitch * 1.5, .49, .24, 'triangle');
    tone(pitch * 2, pitch * 1.98, .33, .11, 'sine', .06);
    tail(.53);
  }

  function snapCue() {
    if (!start()) return;
    if (snap) {
      const source = context.createBufferSource();
      source.buffer = snap;
      source.connect(voice);
      source.start();
      tail(snap.duration);
    } else {
      air(3600, 360, .40, .8, 0, .6);
      tone(91, 27, .57, .32);
      tail(.62);
    }
  }

  return { prime, stop, cue, stone, snap: snapCue };
}
