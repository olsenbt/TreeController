import { getStored, setStored } from './storage.js';
import { loadMarvel, marvelCommand, media } from './marvel-data.js';
import { createMarvelAudio } from './marvel-audio.js';

import { archive, assembly, control, dossier, element } from './marvel-views.js';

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

  function cue(id) {
    if (!muted && (catalog?.recordings[id] || id === 'snap')) audio.cue(id);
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
      (subject.group !== 5 || session.unlocked.has(subject.id)));
  }

  function render() {
    if (view === 'roster') {
      viewport.replaceChildren(archive(catalog, session, active, {
        open: changeScreen, random, assemble, restore: () => restore(), recover: unlockDeadpool, reset,
      }));
    } else if (view === 'assembly') {
      viewport.replaceChildren(assembly(catalog, session, signalMessage, { back: exitAssembly }));
    } else if (catalog.byId.has(view)) {
      const subject = catalog.byId.get(view);
      viewport.replaceChildren(dossier(subject, catalog, session, active === view, {
        activate: () => activate(subject), recording: () => replay(subject), back: () => changeScreen('roster'), logan: unlockWolverine,
      }));
    }
  }

  async function ordinary(subject, signal) {
    signalMessage = 'AUTHENTICATING SIGNATURE…';
    setControls();
    cue(subject.id);
    const masked = session.missing.size > 0;
    return command(subject, signal, { masked, clean: masked ? subject : null });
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
      cue('assembly-bed');
      for (const index of catalog.team.keys()) {
        if (index && !await delay(catalog.beat - (index === 1 && result === 'live' ? .35 : 0), signal)) return;
        session.assembled = index + 1;
        signalMessage = '';
        const item = viewport.querySelectorAll('.shield-assembly-team li')[index];
        item.dataset.linked = 'true';
        item.querySelector('.shield-team-status').textContent = 'Online';
        viewport.querySelector('.shield-link-count').textContent = session.assembled + ' / ' + catalog.team.length + ' signatures linked';
        setControls();
      }
      if (!await delay(catalog.beat, signal)) return;
      signalMessage = 'HOLD FOR COMMAND';
      setControls();
      viewport.querySelector('.shield-assembly').classList.add('shield-converging');
      cue('assembly');
      if (!await delay(catalog.assemblyImpact, signal)) return;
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

  async function unlockDeadpool() {
    if (session.unlocked.has('deadpool')) return;
    const readout = viewport.querySelector('.shield-scan-readout');
    session.accessAttempts++;
    readout.textContent = ['ACCESS DENIED / RECORD INTEGRITY 4%', 'ACCESS DENIED / …WADE WAS HERE', 'UNAUTHORIZED USER DETECTED'][session.accessAttempts - 1] || 'UNAUTHORIZED USER DETECTED';
    if (session.accessAttempts < 3) return;
    const signal = begin();
    dialog.classList.add('shield-hijacked');
    cue('deadpool');
    if (!await delay(.54, signal)) return;
    session.unlocked.add('deadpool');
    session.warning = 'ADMIN OVERRIDDEN / Wade says hi.';
    changeScreen('deadpool');
  }

  async function unlockWolverine() {
    if (session.unlocked.has('wolverine')) {
      changeScreen('wolverine');
      return;
    }
    const signal = begin();
    session.unlocked.add('wolverine');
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
      missing: new Set(), unlocked: new Set(), clearTo: null, stoneCount: 0, warning: '', accessAttempts: 0, search: '', collection: -1,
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
    const emblem = element('img', 'shield-boot-emblem');
    emblem.src = media('shield');
    emblem.alt = '';
    const heading = element('h3', '', 'Secure archive');
    const steps = element('ol', 'shield-boot-steps');
    const labels = ['Establish command link', 'Verify access key', 'Mount intelligence archive', 'Access granted'];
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
    frame.append(emblem, heading, meter, steps, skip);
    page.append(frame);
    viewport.replaceChildren(page);
    skip.focus();
    cue('boot');
    for (const item of steps.children) {
      item.dataset.phase = 'working';
      item.lastElementChild.textContent = 'Working';
      if (!await delay(reduceMotion.matches ? .5 : .77, signal)) return;
      item.dataset.phase = 'ready';
      item.lastElementChild.textContent = 'Verified';
      meter.value++;
    }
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
