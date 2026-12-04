import { getStored, setStored } from './storage.js';
import { loadMarvel, marvelCommand, media } from './marvel-data.js';
import { createMarvelAudio } from './marvel-audio.js';

import { advanceRecovery, archive, assembly, control, dossier, element, isRestricted, recovery } from './marvel-views.js';

const discoveryKey = 'marvel_restricted_2026';

function delay(seconds, signal) {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise(resolve => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve(true);
    }, seconds * 1000);
    function abort() {
      clearTimeout(timer);
      resolve(false);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}

function shuffle(records) {
  const result = [...records];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function makeMarvel(dialog, { play, clear, current }) {
  const viewport = dialog.querySelector('#marvel-viewport');
  const sound = dialog.querySelector('#marvel-sound');
  const brand = dialog.querySelector('.shield-brand img');
  const brandTitle = dialog.querySelector('#marvel-heading');
  const brandDivision = dialog.querySelector('.shield-brand p');
  const brandImage = brand.getAttribute('src');
  const brandLabel = brandTitle.textContent;
  const brandSubheading = brandDivision.textContent;
  const audio = createMarvelAudio(id => {
    const recording = viewport.querySelector('.shield-recording-control');
    if (!recording) return;
    const playing = id === view;
    recording.lastChild.textContent = playing ? 'Stop recording' : 'Play recording';
    recording.setAttribute('aria-pressed', String(playing));
  });
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let muted = getStored('marvel_muted') === 'true';
  let catalog, session, sequence, view, scroll, active, signalMessage;
  let queue = Promise.resolve();
  let discoveries = new Set();
  try {
    const saved = JSON.parse(sessionStorage.getItem(discoveryKey));
    if (Array.isArray(saved)) discoveries = new Set(saved);
  } catch {}

  function saveDiscoveries() {
    try {
      sessionStorage.setItem(discoveryKey, JSON.stringify([...discoveries]));
    } catch {}
  }

  function updateSound() {
    sound.setAttribute('aria-pressed', String(!muted));
    sound.setAttribute('aria-label', muted ? 'Unmute S.H.I.E.L.D. audio' : 'Mute S.H.I.E.L.D. audio');
  }

  sound.addEventListener('click', () => {
    muted = !muted;
    setStored('marvel_muted', String(muted));
    updateSound();
    if (muted) audio.stop();
    else audio.prime();
  });

  function stopSequence() {
    sequence?.abort();
    sequence = undefined;
    audio.stop();
  }

  function begin() {
    stopSequence();
    if (!muted) audio.prime();
    sequence = new AbortController();
    return sequence.signal;
  }

  function cue(id, options) {
    if (!muted && (catalog?.recordings[id] || id === 'snap')) audio.cue(id, options);
  }

  async function replay(subject) {
    if (audio.playing() === subject.id) {
      audio.stop();
      return;
    }
    if (muted) {
      muted = false;
      setStored('marvel_muted', 'false');
      updateSound();
    }
    const result = await audio.cue(subject.id);
    if (result === false && view === subject.id && dialog.open) {
      signalMessage = 'ARCHIVE RECORDING UNAVAILABLE';
      setControls();
    }
  }

  function enqueue(action) {
    const pending = queue.then(action);
    queue = pending.catch(() => {});
    return pending;
  }

  function command(effect, signal, { masked = false, clean = null } = {}) {
    const runningSession = session;
    return enqueue(async () => {
      if (signal.aborted) return;
      const earlier = runningSession.clearTo;
      if (clean) runningSession.clearTo = clean;
      const result = await play(marvelCommand(effect, runningSession.scope, masked));
      if (!result) runningSession.clearTo = earlier;
      else if (!clean) runningSession.clearTo = null;
      if (!signal.aborted && dialog.open) {
        if (result) active = effect.id || effect.script;
        signalMessage = result === 'preview' ? 'LOCAL SIMULATION ACTIVE' : result ? 'SIGNATURE ACTIVE' : 'REPLICATION FAILED · TRY AGAIN';
      }
      return result;
    });
  }

  function changeScreen(next) {
    const previous = view;
    if (view === 'roster') scroll = viewport.scrollTop;
    view = next;
    const operation = next === 'recovery' ? session.recovery.id : next;
    const hydra = ['hydra', 'red-skull'].includes(operation);
    dialog.dataset.mantle = hydra ? 'hydra' : operation === 'deadpool' ? 'wade' : '';
    if (operation !== 'deadpool') dialog.classList.remove('shield-hijacked');
    brandTitle.textContent = hydra ? 'HYDRA' : operation === 'deadpool' ? 'Wade’s archive' : brandLabel;
    brandDivision.textContent = hydra ? 'Schmidt intelligence network' : operation === 'deadpool' ? 'Acting administrator' : brandSubheading;
    brand.setAttribute('src', hydra ? media('hydra') : brandImage);
    render();
    if (!muted && catalog.recordings[next]) audio.preload(next);
    viewport.scrollTop = next === 'roster' ? scroll : 0;
    const tile = next === 'roster' && catalog.byId.has(previous) ? viewport.querySelector('[data-subject="' + previous + '"]') : null;
    (tile || viewport.querySelector('h3'))?.focus({ preventScroll: true });
  }

  function setControls() {
    const status = viewport.querySelector('.shield-signal-status');
    if (status) status.textContent = signalMessage;
  }

  function available() {
    return catalog.subjects.filter(subject => !session.missing.has(subject.id) &&
      (!isRestricted(subject) || session.unlocked.has(subject.id)));
  }

  function render() {
    if (view === 'roster') {
      viewport.replaceChildren(archive(catalog, session, active, {
        open: changeScreen, random, assemble, restore: () => restore(), recover: recoverFile, inspect: inspectCorrupt, reset,
      }));
    } else if (view === 'assembly') {
      viewport.replaceChildren(assembly(catalog, session, signalMessage, { back: exitAssembly }));
    } else if (view === 'recovery') {
      const { id, back } = session.recovery;
      viewport.replaceChildren(recovery(id, 0, () => {
        stopSequence();
        changeScreen(back);
      }));
    } else if (catalog.byId.has(view)) {
      const subject = catalog.byId.get(view);
      viewport.replaceChildren(dossier(subject, catalog, session, active === view, {
        activate: () => activate(subject), recording: () => replay(subject), back: () => changeScreen('roster'),
        recoverFile, logan: unlockWolverine,
      }));
    }
  }

  function inspectCorrupt() {
    session.deadpoolPrompt = true;
    session.folders.add(5);
    render();
    viewport.querySelector('.shield-wade-prompt button').focus();
  }

  async function recoverFile(id) {
    if (session.unlocked.has(id)) {
      changeScreen(id);
      return;
    }
    const signal = begin();
    session.recovery = { id, back: view };
    changeScreen('recovery');
    if (id === 'deadpool' || id === 'hydra') cue(id);
    const page = viewport.querySelector('.shield-recovery');
    for (const step of [1, 2]) {
      if (!await delay(reduceMotion.matches ? .4 : .86, signal)) return;
      advanceRecovery(page, id, step);
    }
    if (!await delay(reduceMotion.matches ? .4 : .86, signal)) return;
    session.unlocked.add(id);
    session.folders.add(5);
    if (id === 'hydra') session.unlocked.add('red-skull');
    saveDiscoveries();
    if (id === 'deadpool') session.warning = 'ADMIN OVERRIDDEN / Wade says hi.';
    changeScreen(id === 'hydra' ? 'red-skull' : id);
  }

  async function ordinary(subject, signal) {
    signalMessage = 'AUTHENTICATING SIGNATURE…';
    setControls();
    const synchronized = subject.id === 'jarvis';
    const starting = performance.now();
    if (!synchronized) cue(subject.id);
    const masked = session.missing.size > 0;
    const result = await command(subject, signal, { masked, clean: masked ? subject : null });
    if (synchronized && result && !signal.aborted) {
      const offset = result === 'live' ? Math.min(.35, (performance.now() - starting) / 1000) : 0;
      cue(subject.id, { offset });
    }
    return result;
  }

  async function activate(subject, signal = begin()) {
    if (subject.id === 'thanos' && !session.missing.size) return snap(signal);
    if ((subject.id === 'hulk' || subject.id === 'iron-man') && session.missing.size) return restore(signal);
    if (session.snapPending) {
      session.snapPending = false;
      session.stoneCount = 0;
      session.warning = '';
    }
    if (subject.id === 'deadpool') dialog.classList.add('shield-hijacked');
    await ordinary(subject, signal);
    if (!signal.aborted) setControls();
  }

  async function random() {
    if (session.snapPending) {
      session.snapPending = false;
      session.stoneCount = 0;
    }
    const signal = begin();
    const records = shuffle(available());
    const selected = records[0];
    if (!selected) return;
    const readout = viewport.querySelector('.shield-scan-readout');
    const candidates = [...records.slice(1, reduceMotion.matches ? 3 : 8), selected];
    for (const [index, subject] of candidates.entries()) {
      readout.textContent = 'SCANNING / ' + subject.name.toUpperCase();
      if (!await delay(.065 + index * .023, signal)) return;
    }
    changeScreen(selected.id);
    await activate(selected, signal);
  }

  function cosmic(message) {
    session.warning = message;
    if (view === 'thanos') {
      viewport.querySelectorAll('.shield-stones span').forEach((stone, index) => {
        stone.dataset.charged = String(index < session.stoneCount);
      });
      viewport.querySelector('.shield-cosmic-status').textContent = message;
      setControls();
    } else if (view === 'roster') {
      const position = viewport.scrollTop;
      render();
      viewport.scrollTop = position;
    }
  }

  async function snap(signal) {
    session.snapPending = true;
    session.stoneCount = 0;
    signalMessage = 'COSMIC SIGNATURE DETECTED';
    cosmic('SYNCHRONIZING THE INFINITY STONES');
    const thanos = catalog.byId.get('thanos');
    const result = await command(catalog.snap, signal, { clean: thanos });
    if (signal.aborted) return;
    if (!result) {
      session.snapPending = false;
      cosmic('GAUNTLET CONNECTION FAILED');
      return;
    }
    for (const index of catalog.stones.keys()) {
      if (index && !await delay(catalog.stoneBeat - (index === 1 && result === 'live' ? .35 : 0), signal)) return;
      session.stoneCount = index + 1;
      cosmic('INFINITY STONE SYNCHRONIZATION / ' + Math.round(100 * (index + 1) / 6) + '%');
    }
    if (!await delay(catalog.snapAt - catalog.stoneBeat * 5, signal)) return;
    cue('snap');
    const records = shuffle(available().filter(subject => subject.id !== 'thanos'));
    session.missing = new Set(records.slice(0, Math.round(records.length / 2)).map(subject => subject.id));
    session.snapPending = false;
    dialog.classList.add('shield-snapped');
    cosmic('CRITICAL EVENT / ' + session.missing.size + ' LIFE SIGNATURES LOST');
    if (catalog.byId.has(view) && session.missing.has(view)) changeScreen('roster');
  }

  async function restore(signal = begin()) {
    const hulk = catalog.byId.get('hulk');
    session.snapPending = false;
    cosmic('EMERGENCY GAMMA AUTHORIZATION');
    cue(hulk.id);
    const result = await command(catalog.restore, signal, { clean: hulk });
    if (signal.aborted || !result) return false;
    if (!await delay(catalog.restoreAt - (result === 'live' ? .35 : 0), signal)) return false;
    cue('snap');
    session.missing.clear();
    session.stoneCount = 0;
    dialog.classList.remove('shield-snapped');
    dialog.classList.add('shield-restored');
    cosmic('SIGNATURES RESTORED');
    return true;
  }

  async function assemble() {
    const signal = begin();
    session.previous = current();
    session.assemblyRunning = true;
    session.assembled = 0;
    signalMessage = '';
    if (!muted) {
      audio.preload('assembly');
      audio.preload('assembly-bed');
      for (const subject of catalog.team) audio.preload(subject.id);
    }
    changeScreen('assembly');
    if (session.missing.size || session.snapPending) {
      signalMessage = 'EMERGENCY GAMMA AUTHORIZATION';
      setControls();
      if (!await restore(signal)) {
        if (!signal.aborted) {
          session.assemblyRunning = false;
          render();
        }
        return;
      }
      if (!await delay(1.15, signal)) return;
      session.previous = catalog.byId.get('hulk');
    }
    const result = await command(catalog.assembly, signal);
    if (signal.aborted) return;
    if (result) {
      const lead = result === 'live' ? .35 : 0;
      const start = performance.now() - lead * 1000;
      const at = seconds => delay(Math.max(0, seconds - (performance.now() - start) / 1000), signal);
      cue('assembly-bed', { channel: 'bed', offset: lead });
      for (const index of catalog.team.keys()) {
        if (index && !await at(catalog.beat * index)) return;
        session.assembled = index + 1;
        signalMessage = '';
        cue(catalog.team[index].id, { limit: catalog.beat - .18 });
        const item = viewport.querySelectorAll('.shield-assembly-team li')[index];
        item.dataset.linked = 'true';
        item.querySelector('.shield-team-status').textContent = 'Online';
        viewport.querySelector('.shield-link-count').textContent = session.assembled + ' / ' + catalog.team.length + ' signatures linked';
        setControls();
      }
      const linked = catalog.beat * catalog.team.length;
      if (!await at(linked)) return;
      signalMessage = 'CONVERGING ON THE ARC REACTOR';
      setControls();
      viewport.querySelector('.shield-assembly').classList.add('shield-converging');
      cue('assembly');
      audio.stop('bed', .55);
      if (!await at(linked + catalog.assemblyImpact)) return;
      signalMessage = 'ALL SYSTEMS SYNCHRONIZED';
    }
    session.assemblyRunning = false;
    const focused = viewport.querySelector('.shield-assembly .shield-dossier-bar button') === document.activeElement;
    render();
    if (focused) viewport.querySelector('.shield-assembly .shield-dossier-bar button').focus();
  }

  function exitAssembly() {
    if (session.assemblyRunning) {
      stopSequence();
      const previous = session.previous;
      const scope = session.scope;
      enqueue(() => {
        if (session?.scope === scope && view === 'roster' && !sequence && previous && current().script === catalog.assembly.script) {
          return play(previous);
        }
      });
      session.assemblyRunning = false;
    }
    changeScreen('roster');
  }

  async function unlockWolverine() {
    if (session.unlocked.has('wolverine')) {
      changeScreen('wolverine');
      return;
    }
    const signal = begin();
    session.unlocked.add('wolverine');
    saveDiscoveries();
    const logan = catalog.byId.get('wolverine');
    changeScreen('wolverine');
    dialog.classList.remove('shield-hijacked');
    dialog.classList.add('shield-slashed');
    await ordinary(logan, signal);
    if (signal.aborted) return;
    setControls();
    dialog.classList.remove('shield-slashed');
  }

  function newSession() {
    return {
      scope: Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, '0')).join(''),
      missing: new Set(), unlocked: discoveries, folders: new Set(), clearTo: null, stoneCount: 0,
      warning: discoveries.has('deadpool') ? 'ADMIN OVERRIDDEN / Wade says hi.' : '',
    };
  }

  function cleanup(previous, unloading = false) {
    if (!previous) return;
    if (unloading) {
      if (previous.clearTo) clear(previous.clearTo, previous.scope, true);
      return;
    }
    enqueue(async () => {
      if (previous.clearTo) await clear(previous.clearTo, previous.scope);
      const playing = current();
      if (previous.assemblyRunning && previous.previous && playing.script === catalog.assembly.script
          && playing.marvelScope === previous.scope) await play(previous.previous);
    });
  }

  function reset() {
    stopSequence();
    cleanup(session);
    discoveries.clear();
    saveDiscoveries();
    session = newSession();
    active = undefined;
    scroll = 0;
    dialog.classList.remove('shield-hijacked', 'shield-snapped', 'shield-slashed', 'shield-restored');
    changeScreen('roster');
    viewport.scrollTop = 0;
  }

  async function boot(signal) {
    const page = element('section', 'shield-boot');
    const frame = element('div', 'shield-boot-frame');
    const scanner = element('div', 'shield-boot-scanner');
    const emblem = element('img', 'shield-boot-emblem');
    emblem.src = media('shield');
    emblem.alt = '';
    scanner.setAttribute('aria-hidden', 'true');
    scanner.append(emblem, element('span', 'shield-boot-sweep'));
    const heading = element('h3', '', 'Secure archive');
    const steps = element('ol', 'shield-boot-steps');
    const labels = ['Receive Triskelion broadcast', 'Verify access key', 'Decrypt intelligence archive', 'Access granted'];
    for (const label of labels) {
      const item = element('li', '', label);
      item.append(element('span', 'shield-code', 'Queued'));
      steps.append(item);
    }
    const meter = document.createElement('progress');
    meter.max = 4;
    meter.value = 0;
    meter.setAttribute('aria-label', 'Archive connection progress');
    const skip = control('Skip sequence', () => {
      stopSequence();
      changeScreen('roster');
    });
    frame.append(scanner, heading, meter, steps, skip);
    page.append(frame);
    viewport.replaceChildren(page);
    skip.focus();
    cue('boot');
    for (const item of steps.children) {
      item.dataset.phase = 'working';
      item.lastElementChild.textContent = 'Working';
      if (!await delay(reduceMotion.matches ? .56 : .88, signal)) return;
      item.dataset.phase = 'ready';
      item.lastElementChild.textContent = 'Verified';
      meter.value++;
    }
    scanner.dataset.verified = 'true';
    if (await delay(.45, signal)) changeScreen('roster');
  }

  function leave() {
    if (dialog.open || !session) return;
    stopSequence();
    cleanup(session);
    session = undefined;
  }
  function exit() {
    dialog.close();
    leave();
  }
  dialog.querySelector('#marvel-exit').addEventListener('click', exit);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    exit();
  });
  dialog.addEventListener('close', leave);
  window.addEventListener('pagehide', () => cleanup(session, true));
  updateSound();

  return async () => {
    if (dialog.open) return;
    session = newSession();
    scroll = 0;
    active = current().id || current().script;
    view = undefined;
    dialog.className = '';
    dialog.dataset.mantle = '';
    brandTitle.textContent = brandLabel;
    brandDivision.textContent = brandSubheading;
    brand.setAttribute('src', brandImage);
    viewport.replaceChildren(element('p', 'shield-loading', 'Decrypting intelligence records…'));
    dialog.showModal();
    const signal = begin();
    try {
      catalog = await loadMarvel();
      if (signal.aborted) return;
      if (!muted) audio.preload('snap');
      boot(signal);
    } catch {
      if (!signal.aborted) viewport.replaceChildren(element('p', 'shield-loading', 'Database unavailable. Close and reopen S.H.I.E.L.D. to retry.'));
    }
  };
}
