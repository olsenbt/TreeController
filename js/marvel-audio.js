import { media } from './marvel-data.js';

export function createMarvelAudio(onPlayback) {
  let context;
  let source;
  let name;
  let generation = 0;
  const files = new Map();

  function prime() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      if (!context) context = new Audio();
      if (context.state === 'suspended') context.resume().catch(() => {});
    } catch {
      return;
    }
    return context;
  }

  function preload(id) {
    if (!context) return;
    if (!files.has(id)) {
      files.set(id, fetch(media(id === 'snap' ? 'snap' : 'recordings/' + id, '.mp3')).then(response => {
        if (!response.ok) throw new Error('Recording unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => {
        files.delete(id);
        return null;
      }));
    }
    return files.get(id);
  }

  function stop() {
    generation++;
    if (source) {
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    name = undefined;
    onPlayback(name);
  }

  async function cue(id) {
    stop();
    if (!prime()) return false;
    const revision = generation;
    const clip = await preload(id);
    if (revision !== generation) return;
    if (!clip) return false;
    source = context.createBufferSource();
    source.buffer = clip;
    source.connect(context.destination);
    source.onended = stop;
    name = id;
    source.start();
    onPlayback(name);
    return true;
  }

  return { prime, stop, preload, cue, playing: () => name };
}
