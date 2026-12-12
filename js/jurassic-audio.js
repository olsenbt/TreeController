import { parkMedia } from './jurassic-world.js';

const species = new Set(['brachiosaurus','triceratops','gallimimus','parasaurolophus','dilophosaurus','stegosaurus','ankylosaurus','rex','raptor','spinosaurus','carnotaurus','compy','pteranodon','mosasaurus','frill','distant']);
const replacement = { click:'relay', scan:'relay', fence:'static', restored:'welcome', radio:'static', bells:'gate', alarm:'relay', helicopter:'vehicle', fan:'generator' };
const audioAssets = new Set(['theme','journey','welcome','welcome-voice','rex','raptor','brachiosaurus','dilophosaurus','frill','denied','expense','mirror',
  'triceratops','gallimimus','parasaurolophus','stegosaurus','ankylosaurus','spinosaurus','carnotaurus','compy','pteranodon','mosasaurus','distant','footstep','breath',
  'rain','jungle','wind','thunder','generator','gate','metal','relay','failed','static','vehicle','shutdown','helicopter','alarm','bells',
  'dispatch-storm','dispatch-fence','dispatch-power','dispatch-approach','dispatch-recovery','dispatch-tour','dispatch-security',
  'night-ballast','night-contact','night-fault','night-seal','night-release','door_stinger','night-sprint',
  'night-shriek-raptor','night-shriek-dilophosaurus','night-shriek-carnotaurus','night-shriek-rex',
  'night-orientation','night-airlift','night-rescue','night-menu','night-island-tape','night-music-box',
  'jp_day1','jp_day2','jp_day3','jp_day4','night-room-tone','night-hall-shock','night-rex-run',
  'power_outage','night-drift','night-pulse','night-daybreak',
  'night-death-raptor','night-death-dilophosaurus','night-death-carnotaurus','night-death-rex',
  'night-shutter-down','night-shutter-up','night-crt-on','night-crt-off','night-crt-switch','night-signal-loss',
  'night-office-fan','night-field-charge','night-field-impact','night-field-hit','night-guard-scream']);

export function jurassicAudio() {
  let context, output, muted = false, routed = true, session, sequence = 0, generation = 0, score;
  let levels = { ambience:.62, roar:.65, music:.46, master:1 };
  const buffers = new Map(), active = new Set(), loops = new Map();
  const channels = new Map(), channelVersions = new Map();

  function unlock(onReady) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return false;
    if (!context) {
      context = new Audio(); output = context.createGain();
      const limiter = context.createDynamicsCompressor(); limiter.threshold.value = -15; limiter.ratio.value = 12;
      output.connect(limiter).connect(context.destination);
      updateVolume();
    }
    if (context.state !== 'running') void context.resume().then(() => onReady?.()).catch(() => {});
    else onReady?.();
    for (const cue of ['theme','journey','welcome','jungle','rain','relay','rex','raptor','footstep','static']) void load(cue);
    return true;
  }

  function load(key) {
    if (!buffers.has(key)) {
      buffers.set(key, fetch(parkMedia('audio',key,'mp3')).then(response => {
        if (!response.ok) throw Error('Audio cue unavailable');
        return response.arrayBuffer();
      }).then(bytes => context.decodeAudioData(bytes)).catch(() => { buffers.delete(key); return null; }));
    }
    return buffers.get(key);
  }

  function updateVolume() {
    if (context) output.gain.setTargetAtTime(muted || !routed ? 0 : .83 * levels.master, context.currentTime,.035);
  }

  function chain(buffer,pan,volume) {
    const source = context.createBufferSource(), level = context.createGain();
    source.buffer = buffer;
    level.gain.value = volume;
    source.connect(level);
    if (context.createStereoPanner) {
      const stereo = context.createStereoPanner(); stereo.pan.value = pan;
      level.connect(stereo).connect(output);
    } else level.connect(output);
    active.add(source);
    source.onended = () => { active.delete(source); source.disconnect(); };
    return { source, level };
  }

  async function cue(key, intensity = .65, pan = 0, options={}) {
    if (!context || muted || !routed) return false;
    const frame = generation;
    const actual = audioAssets.has(key) ? key : replacement[key];
    if (!actual) return false;
    const channel = options.channel;
    if (channel) stopChannel(channel);
    const channelVersion = channelVersions.get(channel);
    let buffer = await load(actual);
    if (!buffer && replacement[key] && replacement[key] !== actual) buffer = await load(replacement[key]);
    if (!buffer || frame !== generation || channelVersions.get(channel) !== channelVersion || muted || !routed) return false;
    const offset = Math.max(0, options.offset || 0);
    if (offset >= buffer.duration) return false;
    const length = Math.min(buffer.duration - offset, options.length ?? buffer.duration);
    if (length <= 0) return false;
    const volume = options.music ? levels.music * .74 : species.has(key) ? levels.roar : 1;
    const { source } = chain(buffer,pan,volume * intensity);
    const rate = options.rate ?? 1;
    source.playbackRate.value = rate;
    if (channel) {
      channels.set(channel, source);
      source.addEventListener('ended', () => { if (channels.get(channel) === source) channels.delete(channel); });
    }
    if (options.music) {
      if (score) { try { score.stop(); } catch {} }
      score = source;
    }
    const deferred = options.wait && new Promise(resolve => source.addEventListener('ended', resolve, { once:true }));
    if (options.onEnd) source.addEventListener('ended', () => {
      if (frame === generation && channelVersions.get(channel) === channelVersion) options.onEnd();
    }, { once:true });
    const began = context.currentTime;
    source.start(began,offset,length);
    options.onStart?.(length / rate, () => offset + Math.min(length, (context.currentTime - began) * rate));
    if (deferred) await deferred;
    return true;
  }

  function stopChannel(channel) {
    channelVersions.set(channel, (channelVersions.get(channel) || 0) + 1);
    const source = channels.get(channel);
    if (source) { try { source.stop(); } catch {} }
    channels.delete(channel);
  }

  function signal(kind, offset = 0, onEnd) {
    if (!context || muted || !routed) return;
    const ring = kind === 'ring';
    const duration = ring ? 2.85 : .115;
    const buffer = context.createBuffer(1, Math.ceil(duration * context.sampleRate), context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const t = i / context.sampleRate;
      const tone = frequency => Math.sin(2 * Math.PI * frequency * t);
      if (ring) {
        const beat = t % 1.53;
        if (beat >= .91) continue;
        const envelope = Math.min(1, beat / .014, (.91 - beat) / .04);
        const bell = (tone(831) + .52 * tone(998) + .22 * tone(1606)) * (.61 + .39 * tone(28) ** 2);
        samples[i] = envelope * bell * .18;
      } else {
        // Two contacts in the handset cradle, separated by 32 ms.
        const age = t < .032 ? t : t - .032;
        samples[i] = .44 * Math.exp(-age * 95) * (tone(t < .032 ? 1150 : 480) + Math.random() - .5);
      }
    }
    const channel = 'handset';
    stopChannel(channel);
    const { source } = chain(buffer, -.16, 1);
    channels.set(channel, source);
    source.addEventListener('ended', () => {
      if (channels.get(channel) !== source) return;
      channels.delete(channel);
      onEnd?.();
    }, { once: true });
    const began = context.currentTime;
    source.start(began, offset);
    return () => Math.min(duration, offset + context.currentTime - began);
  }

  function layers(wanted, immediate = false) {
    for (const [key, entry] of loops) if (!(key in wanted)) {
      entry.cancelled = true;
      if (entry.track) {
        if (immediate) entry.track.source.stop();
        else if (key === 'night-ballast') {
          entry.track.level.gain.setTargetAtTime(0, context.currentTime, .006);
          entry.track.source.stop(context.currentTime + .035);
        }
        else { entry.track.level.gain.setTargetAtTime(0,context.currentTime,.25); entry.track.source.stop(context.currentTime+1.1); }
      }
      loops.delete(key);
    }
    if (!context || muted || !routed) return;
    for (const [key, volume] of Object.entries(wanted)) {
      const existing = loops.get(key);
      if (existing) {
        existing.volume = volume;
        existing.track?.level.gain.setTargetAtTime(volume,context.currentTime,.38);
        continue;
      }
      const entry = { track: null, volume, cancelled:false };
      loops.set(key,entry);
      load(key).then(buffer => {
        if (!buffer || entry.cancelled || loops.get(key)!==entry) return;
        entry.track=chain(buffer,0,0);
        entry.track.source.loop=true; entry.track.source.start();
        entry.track.level.gain.setTargetAtTime(entry.volume,context.currentTime,key === 'night-ballast' ? .009 : .38);
      });
    }
  }

  function stop(keepChannel) {
    generation++;
    for (const entry of loops.values()) entry.cancelled = true;
    loops.clear();
    const keep = channels.get(keepChannel);
    for (const source of active) {
      if (source !== keep) { try { source.stop(); } catch {} }
    }
    active.clear(); channels.clear(); score = null;
    if (keep) {
      active.add(keep);
      channels.set(keepChannel, keep);
    }
  }

  function configure(value) {
    if (value.master !== undefined && levels.master !== value.master) {
      levels.master = value.master;
      updateVolume();
    }
    levels = { ...levels, ...value };
  }

  function update(state) {
    configure(state.settings);
    if (!context) return;
    if (state.session !== session) { session = state.session; sequence = 0; }
    const phase = state.incident?.phase;
    const quiet = ['blackout','approach','eyes','quiet','hunt','attack'].includes(phase);
    const rainy = ['rain','thunder','cyclone'].includes(state.weather) || state.ambient==='storm';
    const wanted = {};
    if (routed && !muted && !quiet) {
      wanted.jungle = levels.ambience * (rainy ? .16 : state.ambient === 'territory' ? .50 : .54);
      if (rainy) wanted.rain = levels.ambience * .65;
      if (state.weather==='cyclone') wanted.wind = levels.ambience * .39;
      if (state.generator==='online' && !state.main) wanted.generator = levels.ambience * .30;
      if (state.main && state.available?.fences && !state.ambient) wanted.generator = levels.ambience * .075;
      if (phase==='backup' || phase==='damage') wanted.alarm = levels.ambience * .26;
    }
    layers(wanted);
    if (quiet && score) { try { score.stop(); } catch {} score=null; }
    for (const event of state.events) {
      if (event.id <= sequence) continue;
      sequence = event.id;
      if (state.now - event.start > 2.75 || muted || !routed) continue;
      const { kind, detail, pan } = event;
      if (state.ambient && ['rex','raptor','thunder','alarm'].includes(kind) && !state.settings.ambientSurprise) continue;
      if (kind==='arrival') {
        void cue(state.tour ? 'journey' : 'theme',.76,0,{music:true});
        if (state.tour) void cue('dispatch-tour',.55);
      } else if (kind==='restored') void cue('welcome',.74,0,{music:true});
      else if (kind==='radio') {
        void cue('static',.24,pan,{length:.44});
        const dispatch = detail==='approach' || /outside|position|approach/i.test(detail) ? 'approach'
          : /recover|checklist/i.test(detail) ? 'recovery' : /power|auxiliary/i.test(detail) ? 'power' : 'security';
        void cue('dispatch-'+dispatch,.73,pan);
      } else {
        const amount = kind==='footstep' ? Math.min(1,.23+.12*(Number(detail)||2)) : kind==='rex' && phase==='attack' ? 1 : .66;
        void cue(kind, amount, pan);
        if (phase==='surge' && kind==='relay') void cue('dispatch-fence',.56,-.25);
        if (phase==='storm' && kind==='thunder') void cue('dispatch-storm',.45,-.15);
        if (phase==='blackout' && kind==='shutdown') void cue('dispatch-power',.52,-.38);
      }
    }
  }

  return { unlock, cue, signal, update, stop, stopChannel, configure, layers,
    preload(keys) { return context ? Promise.all(keys.map(load)) : Promise.resolve([]); },
    theme() { if (unlock()) void cue('theme',.71,0,{music:true}); },
    enabled() { return !muted; }, ready() { return context?.state === 'running'; },
    mute(value) { muted=value; updateVolume(); if (muted) stop(); else unlock(); },
    route(value) { routed=value; updateVolume(); if (!routed) stop(); else unlock(); },
  };
}
