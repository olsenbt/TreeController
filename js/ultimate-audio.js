import { getStored, setStored } from './storage.js';

const root = './assets/ultimatrix/';
const voicePath = id => id === 'rath' ? root + 'rath.mp3' : './assets/omnitrix/' + id + '-show.mp3';

export function watchAudio(mediaAccess) {
  const buffers = new Map();
  const channels = new Map();
  let context, output, open = false;
  let muted = getStored('ultimatrix-muted') === 'yes';

  function load(path, task) {
    if (path.startsWith('line/')) {
      const fetchLine = mediaAccess();
      if (!fetchLine) return;
      task.controller = new AbortController();
      return fetchLine(path.slice(5) + '.mp3', task.controller.signal)
        .then(blob => blob.arrayBuffer()).then(bytes => context.decodeAudioData(bytes)).catch(() => undefined);
    }
    if (!buffers.has(path)) buffers.set(path, fetch(path).then(response => {
      if (!response.ok) throw Error('Audio unavailable');
      return response.arrayBuffer();
    }).then(data => context.decodeAudioData(data)).catch(() => { buffers.delete(path); }));
    return buffers.get(path);
  }

  function stop(channel) {
    const active = channels.get(channel);
    channels.delete(channel);
    active?.controller?.abort();
    if (!active?.node) return;
    const now = context.currentTime;
    active.gain.gain.setTargetAtTime(0, now, .012);
    active.node.stop(now + .06);
  }

  function duck(value) {
    const bed = channels.get('music');
    if (bed?.gain) bed.gain.gain.setTargetAtTime(value, context.currentTime, .09);
  }

  async function cue(channel, path, volume, rate = 1, delay = 0) {
    if (!context || muted || !open) return;
    stop(channel);
    const task = {};
    channels.set(channel, task);
    const buffer = await load(path, task);
    if (channels.get(channel) !== task) return;
    if (!buffer) {
      channels.delete(channel);
      if (channel === 'voice') duck(.23);
      return;
    }
    const node = task.node = context.createBufferSource();
    const gain = task.gain = context.createGain();
    node.buffer = buffer;
    node.loop = channel === 'music';
    node.playbackRate.value = rate;
    gain.gain.value = node.loop && channels.has('voice') ? .06 : volume;
    node.connect(gain).connect(output);
    if (channel === 'voice') duck(.055);
    node.onended = () => {
      if (channels.get(channel) !== task) return;
      channels.delete(channel);
      if (channel === 'voice') duck(.23);
    };
    node.start(context.currentTime + delay);
  }

  function start() {
    open = true;
    if (muted || !window.AudioContext) return;
    if (!context) {
      context = new AudioContext();
      output = context.createDynamicsCompressor();
      output.threshold.value = -12;
      output.ratio.value = 5;
      output.connect(context.destination);
    }
    context.resume().catch(() => {});
    load(root + 'tick.mp3');
    load(root + 'burst.mp3');
    cue('music', root + 'pulse.mp3', .23);
  }
  function silence() {
    for (const key of channels.keys()) stop(key);
  }
  function cancel() {
    stop('voice');
    stop('burst');
    duck(.23);
  }
  function voice(id, delay = 0, line) {
    if (id || line) cue('voice', id ? voicePath(id) : 'line/' + line, .85, 1, delay);
  }
  return {
    start, cancel, voice,
    get muted() { return muted; },
    warm(id) { if (context && !muted && id) load(voicePath(id)); },
    step(dir) { cue('tick', root + 'tick.mp3', .45, dir > 0 ? 1.16 : .86); },
    burst(id) {
      stop('tick');
      cue('burst', root + 'burst.mp3', .56);
      voice(id, .73);
    },
    toggle() {
      muted = !muted;
      setStored('ultimatrix-muted', muted ? 'yes' : 'no');
      if (muted) silence();
      else if (open) start();
    },
    close() { open = false; silence(); },
  };
}
