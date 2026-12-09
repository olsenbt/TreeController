export function gatheringAudio() {
  let context, bus, low, high, humGain, noise;
  let enabled = true;

  function unlock() {
    if (!enabled) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) {
        context = new Audio();
        bus = context.createGain();
        bus.gain.value = .55;
        bus.connect(context.destination);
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
        noise = context.createBuffer(1, Math.floor(context.sampleRate * .7), context.sampleRate);
        const values = noise.getChannelData(0);
        for (let i = 0; i < values.length; i++) values[i] = Math.random() * 2 - 1;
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
    humGain.gain.setTargetAtTime(on && enabled ? .088 + .038 * energy : 0, now, .095);
  }

  function cue(kind, strength = .7) {
    if (!enabled || !noise) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    const ignite = kind === 'ignite';
    const retract = kind === 'retract';
    const block = kind === 'block';
    const length = ignite || retract ? .61 : .24 + strength * .24;
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = block ? 2.3 : .72;
    filter.frequency.setValueAtTime(ignite ? 155 : block ? 1240 : 580 + 820 * strength, now);
    filter.frequency.exponentialRampToValueAtTime(ignite ? 1030 : retract ? 88 : 155, now + length);
    envelope.gain.setValueAtTime(.001, now);
    envelope.gain.exponentialRampToValueAtTime(.23 + strength * .19, now + .045);
    envelope.gain.exponentialRampToValueAtTime(.001, now + length);
    source.connect(filter).connect(envelope).connect(bus);
    source.start(now);
    source.stop(now + length);
  }

  return { unlock, hum, cue, enable(value) { enabled = value; if (!value) hum(false); } };
}
