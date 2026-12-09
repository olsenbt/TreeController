export const audioCues = {
  workshop: 'Workshop ambience', music: 'Music', journey: 'Begin construction', move: 'Menu movement',
  crystal: 'Crystal selection', part: 'Component install', build: 'Ignition buildup', lock: 'Hilt lock',
  ignite: 'Blade ignition', idle: 'Blade hum', swing: 'Blade swing', retract: 'Blade retraction',
  block: 'Block', clash: 'Clash', force: 'Force ability', victory: 'Victory',
};

const categories = { workshop: 'ambient', music: 'music', idle: 'hum' };
const aliases = { confirm: 'crystal', rise: 'build', horizontal: 'swing', vertical: 'swing-alt', diagonal: 'swing-alt', thrust: 'swing',
  push: 'force', pull: 'force', heal: 'force', stasis: 'force', choke: 'force', repulse: 'force', meditation: 'force', hit: 'block', round: 'lock' };
const recordings = { journey: 'droid', move: 'droid', crystal: 'droid', part: 'block', build: 'force', lock: 'clash',
  ignite: 'ignite', idle: 'idle', swing: 'swing', 'swing-alt': 'swing-alt', retract: 'retract', block: 'block', clash: 'clash',
  force: 'force', lightning: 'lightning', victory: 'droid' };
const audioURL = name => new URL(`../assets/gathering/audio/${name}.mp3`, import.meta.url);

function library() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('gathering-recordings', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('cues');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function gatheringAudio() {
  const files = new Map();
  const buffers = new Map();
  const loops = new Map();
  const recent = new Map();
  const bus = {};
  let context, master, enabled = true, ambience = false, humming = false, humEnergy = 0;
  let levels = { master: .65, music: .22, ambient: .33, effects: .62, hum: .58 };
  const store = library().catch(() => null);
  const ready = store.then(db => db && new Promise(resolve => {
    const req = db.transaction('cues', 'readonly').objectStore('cues').openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) resolve();
      else { files.set(cursor.key, cursor.value); cursor.continue(); }
    };
    req.onerror = () => resolve();
  }));

  function unlock() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!enabled || !Audio) return;
    if (!context) {
      context = new Audio();
      master = context.createGain();
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -18; limiter.ratio.value = 10;
      master.connect(limiter).connect(context.destination);
      for (const channel of ['ambient', 'music', 'hum', 'effects']) {
        bus[channel] = context.createGain(); bus[channel].connect(master);
      }
      configure();
      for (const name of new Set(Object.values(recordings))) void sample(name);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  }

  const builtIn = new Map();
  function sample(name) {
    if (!builtIn.has(name)) builtIn.set(name, fetch(audioURL(name)).then(response => {
      if (!response.ok) throw Error('Recording unavailable');
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes)).catch(() => { builtIn.delete(name); return null; }));
    return builtIn.get(name);
  }

  async function buffer(name) {
    await ready;
    const file = files.get(name) || (name === 'swing-alt' ? files.get('swing') : null);
    if (!file) return recordings[name] ? sample(recordings[name]) : null;
    if (!buffers.has(file)) buffers.set(file, file.arrayBuffer().then(bytes => context.decodeAudioData(bytes)).catch(() => null));
    return buffers.get(file);
  }

  function configure(values = {}) {
    levels = { ...levels, ...values };
    if (!context) return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(enabled ? levels.master * .82 : 0, now, .09);
    for (const [name, node] of Object.entries(bus)) node.gain.setTargetAtTime(levels[name], now, .09);
  }

  async function loop(name, wants) {
    if (!context) return;
    const previous = loops.get(name);
    if (previous || !wants()) {
      if (previous && !wants()) {
        previous.gain.gain.setTargetAtTime(0, context.currentTime, .11);
        previous.source.stop(context.currentTime + .5);
        loops.delete(name);
      }
      return;
    }
    const data = await buffer(name);
    if (!data || !wants() || loops.has(name)) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = data; source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(bus[categories[name]]);
    source.start();
    gain.gain.setTargetAtTime(1, context.currentTime, .18);
    loops.set(name, { source, gain });
  }

  function hum(on, energy = 0) {
    humming = on; humEnergy = energy;
    void loop('idle', () => enabled && humming).then(() => {
      const track = loops.get('idle');
      if (!track) return;
      track.gain.gain.setTargetAtTime(.57 + humEnergy * .43, context.currentTime, .11);
      track.source.playbackRate.setTargetAtTime(1 + humEnergy * .09, context.currentTime, .13);
    });
  }

  async function cue(id, strength = .7) {
    if (!context || !enabled) return;
    const name = Object.hasOwn(recordings, id) || Object.hasOwn(audioCues, id) ? id : aliases[id];
    if (!name) return;
    const stamp = context.currentTime;
    if (recent.has(name) && stamp - recent.get(name) < .07) return;
    recent.set(name, stamp);
    const data = await buffer(name);
    if (!data || !enabled) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = data;
    gain.gain.value = .72 + strength * .22;
    source.connect(gain).connect(bus.effects);
    const shortDroid = !files.has(name) && recordings[name] === 'droid' && ['move', 'crystal'].includes(name);
    if (shortDroid) source.start(0, name === 'move' ? .05 : .18, .22);
    else source.start();
  }

  function ambient(value) {
    ambience = value;
    for (const name of ['workshop', 'music']) void loop(name, () => enabled && ambience);
  }

  return {
    unlock, configure, cue, hum, ambient, ready,
    count: () => new Set([...Object.keys(recordings), ...files.keys()]).size,
    customCount: () => files.size,
    enable(value) { enabled = value; configure(); ambient(ambience); hum(humming, humEnergy); },
    async install(id, file) {
      if (!Object.hasOwn(audioCues, id) || !file?.size || file.size > 12 * 1024 * 1024) throw Error('Choose an audio file up to 12 MB.');
      await ready;
      if (context) await context.decodeAudioData(await file.arrayBuffer());
      const db = await store;
      if (!db) throw Error('This browser could not save the recording.');
      await new Promise((resolve, reject) => {
        const transaction = db.transaction('cues', 'readwrite');
        transaction.objectStore('cues').put(file, id);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
      });
      buffers.delete(files.get(id)); files.set(id, file);
    },
  };
}
