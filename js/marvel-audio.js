import { media } from './marvel-data.js';

export function createMarvelAudio(onPlayback) {
  let context;
  const channels = { voice: {}, bed: {} };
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

  function setBedLevel(value) {
    const level = channels.bed.gain;
    if (!level) return;
    level.gain.setTargetAtTime(value, context.currentTime, .085);
  }

  function stopChannel(channel, fade) {
    const track = channels[channel];
    track.revision = (track.revision || 0) + 1;
    const { source, gain } = track;
    track.source = track.gain = track.name = undefined;
    if (source) {
      const now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fade);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      source.stop(now + fade);
    }
    if (channel === 'voice') {
      onPlayback(undefined);
      setBedLevel(.60);
    }
  }

  function stop(channel, fade = .08) {
    if (channel) stopChannel(channel, fade);
    else {
      stopChannel('bed', fade);
      stopChannel('voice', fade);
    }
  }

  async function cue(id, { channel = 'voice', offset = 0, limit = Infinity } = {}) {
    stop(channel);
    if (!prime()) return false;
    const track = channels[channel];
    const revision = track.revision;
    const clip = await preload(id);
    if (revision !== track.revision) return;
    if (!clip || clip.duration <= offset) return false;
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = clip;
    source.connect(gain).connect(context.destination);
    track.source = source;
    track.gain = gain;
    track.name = id;
    const duration = Math.min(limit, clip.duration - offset);
    const clipped = duration < clip.duration - offset;
    const now = context.currentTime;
    const level = channel === 'bed' ? (channels.voice.source ? .25 : .60) : .94;
    gain.gain.setValueAtTime(level, now);
    if (clipped) {
      gain.gain.setValueAtTime(level, now + Math.max(0, duration - .16));
      gain.gain.linearRampToValueAtTime(0, now + duration);
    }
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (track.source !== source) return;
      track.source = track.gain = track.name = undefined;
      if (channel === 'voice') {
        onPlayback(undefined);
        setBedLevel(.60);
      }
    };
    source.start(now, offset, duration);
    if (channel === 'voice') {
      setBedLevel(.25);
      onPlayback(id);
    }
    return true;
  }

  return { prime, stop, preload, cue, playing: () => channels.voice.name };
}
