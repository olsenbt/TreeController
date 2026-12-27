import { roster, byLabel, randomFighter } from './smash-fighters.js';
import { initTreePreview } from './tree-preview.js';
import { getStored, setStored } from './storage.js';

const media = './assets/smash/';

function smashAudio(button) {
  const menu = new Audio();
  menu.loop = true;
  let muted = getStored('smash-muted') === 'yes';
  let context, gain, voice, loading;
  function stopVoice() {
    loading?.abort();
    voice?.stop();
    voice = undefined;
  }
  function pause() {
    stopVoice();
    menu.pause();
  }
  function start() {
    button.setAttribute('aria-pressed', String(!muted));
    if (muted || document.hidden) return;
    if (!context) {
      context = new AudioContext();
      gain = context.createGain();
      context.createMediaElementSource(menu).connect(gain).connect(context.destination);
      menu.src = media + 'menu.mp3';
    }
    gain.gain.value = .32;
    context.resume().catch(() => {});
    menu.play().catch(() => {});
  }
  button.onclick = () => {
    muted = !muted;
    setStored('smash-muted', muted ? 'yes' : 'no');
    if (muted) pause();
    start();
  };

  // The video has isolated voice calls. Make a short percussive selection
  // cue with a bright attack and a lower impact as the chip lands.
  function impact(time, hz, end, level, duration) {
    const osc = context.createOscillator(), amp = context.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, time);
    osc.frequency.exponentialRampToValueAtTime(end, time + duration);
    amp.gain.setValueAtTime(level, time);
    amp.gain.exponentialRampToValueAtTime(.001, time + duration);
    osc.connect(amp).connect(context.destination);
    osc.start(time);
    osc.stop(time + duration);
  }

  async function select(clip) {
    if (muted || document.hidden) return;
    stopVoice();
    start();
    const now = context.currentTime;
    impact(now, 2100, 420, .42, .115);
    impact(now + .045, 520, 65, .6, .21);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(.12, now, .04);
    gain.gain.setTargetAtTime(.32, now + 1.65, .28);
    const request = loading = new AbortController();
    try {
      const response = await fetch(media + clip + '.mp3', { signal: request.signal });
      if (!response.ok) return;
      const audio = await context.decodeAudioData(await response.arrayBuffer());
      if (request.signal.aborted) return;
      voice = context.createBufferSource();
      voice.buffer = audio;
      voice.connect(context.destination);
      voice.start(Math.max(context.currentTime, now + .09));
    } catch {
      // A missing or interrupted recording must never block the lights.
    }
  }
  return { start, pause, select };
}

export function makeSmash(dialog, play, refresh) {
  const el = id => dialog.querySelector('#smash-' + id);
  const grid = el('grid'), portrait = el('portrait'), screen = el('screen');
  const sound = smashAudio(el('sound'));
  const tree = initTreePreview(el('tree'), { dark: true, rotate: true });
  const tiles = [...roster, []].map((group, i) => {
    const button = document.createElement('button');
    const name = group.length ? group.map(f => f.name).join(' / ') : 'Random';
    button.setAttribute('aria-label', name);
    button.title = name;
    button.tabIndex = i === 0 ? 0 : -1;
    button.addEventListener('focus', () => {
      for (const tile of tiles) tile.tabIndex = tile === button ? 0 : -1;
    });
    button.onclick = () => {
      if (!group.length) choose(randomFighter());
      else choose(group[selected?.tile === i ? (selected.index + 1) % group.length : 0]);
    };
    grid.append(button);
    return button;
  });
  grid.addEventListener('keydown', event => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -13, ArrowDown: 13 }[event.key];
    if (!step) return;
    event.preventDefault();
    const from = tiles.indexOf(event.target);
    // The short final row is indented two cells.
    let next = from + step;
    if (step === -13 && from >= 78) next += 2;
    if (step === 13 && from >= 65) next = Math.max(78, Math.min(86, next - 2));
    tiles[next]?.focus();
  });

  let selected, queued, timer, sending = false;
  function show(fighter, drop = false) {
    if (!drop && selected === fighter) return;
    grid.querySelector('span')?.remove();
    if (selected) tiles[selected.tile].setAttribute('aria-pressed', 'false');
    selected = fighter;
    portrait.hidden = !fighter;
    const alternatives = fighter && roster[fighter.tile].length > 1;
    el('prev').hidden = el('next').hidden = !alternatives;
    el('tag').textContent = alternatives ? fighter.name : 'Player 1';
    if (fighter) {
      portrait.src = media + fighter.clip + '.webp';
      const tile = tiles[fighter.tile];
      tile.setAttribute('aria-pressed', 'true');
      const chip = document.createElement('span');
      chip.textContent = 'P1';
      chip.setAttribute('aria-hidden', 'true');
      tile.append(chip);
    }
  }

  // The controller accepts a single loop at a time. Coalesce taps during
  // the drop, and send the latest pick after an in-flight upload settles.
  async function send() {
    if (sending || !queued) return;
    const fighter = queued;
    queued = undefined;
    sending = true;
    let result;
    try {
      result = await play(fighter.effect);
    } finally {
      sending = false;
      if (!result && !queued && dialog.open) {
        refresh();
        el('feed').textContent = 'Try again';
      }
      if (queued && !timer) send();
    }
  }
  function choose(fighter) {
    queued = fighter;
    show(fighter, true);
    el('title').textContent = fighter.name;
    el('move').textContent = fighter.move;
    el('feed').textContent = 'Selecting…';
    clearTimeout(timer);
    timer = setTimeout(() => { timer = undefined; send(); }, 210);
    sound.select(fighter.clip);
  }

  function cycle(step) {
    const group = roster[selected.tile];
    choose(group[(selected.index + step + group.length) % group.length]);
  }
  el('prev').onclick = () => cycle(-1);
  el('next').onclick = () => cycle(1);
  el('return').onclick = el('back').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    sound.pause();
    clearTimeout(timer);
    timer = undefined;
    send();
    screen.hidden = true;
    tree.setFrame(undefined);
  });
  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) return;
    if (document.hidden) sound.pause();
    else sound.start();
  });

  function update(effect, frame, live, location) {
    tree.setEffect(effect);
    tree.setFrame(frame);
    if (queued || sending && selected?.effect.name !== effect.name) return;
    const fighter = effect.script === 'studio' ? byLabel.get(effect.name) : undefined;
    show(fighter);
    const title = fighter?.name || 'Tree';
    if (el('title').textContent !== title) el('title').textContent = title;
    el('move').textContent = fighter?.move || effect.name;
    el('feed').textContent = (live ? 'Live' : 'Preview') + ' · ' + location;
    el('feed').dataset.live = live;
  }
  function open() {
    screen.hidden = false;
    dialog.showModal();
    refresh();
    sound.start();
  }
  return { open, tree, update };
}
