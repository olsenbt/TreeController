import { getStored, setStored } from './storage.js';
import { loadMarvel, marvelCommand, media } from './marvel-data.js';
import { createMarvelAudio } from './marvel-audio.js';

function element(tag, css, content) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (content !== undefined) node.textContent = content;
  return node;
}

function control(label, action, css = 'shield-button') {
  const button = element('button', css, label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function portrait(subject, thumbnail = false) {
  const figure = element('span', 'shield-portrait');
  const image = document.createElement('img');
  image.src = media(subject.id, thumbnail ? '-tile.webp' : '.webp');
  image.alt = thumbnail ? '' : subject.name;
  image.decoding = 'async';
  image.loading = thumbnail ? 'lazy' : 'eager';
  image.onerror = () => {
    if (thumbnail && image.src !== media(subject.id)) image.src = media(subject.id);
    else image.hidden = true;
  };
  figure.append(image);
  return figure;
}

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
  const audio = createMarvelAudio();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let muted = getStored('marvel_muted') === 'true';
  let catalog, session, sequence, view, scroll, active, signalMessage;
  let openedOnce = false;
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

  function cue(style) {
    if (!muted) audio.cue(style);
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

  function makeTile(subject) {
    if (session.missing.has(subject.id)) {
      const missing = element('div', 'shield-tile shield-redacted');
      missing.style.setProperty('--accent', '#' + subject.colors[1]);
      missing.setAttribute('aria-label', subject.name + ', signal lost');
      missing.append(portrait(subject, true), element('span', '', 'SIGNAL LOST'));
      return missing;
    }
    const tile = control('', () => changeScreen(subject.id), 'shield-tile');
    tile.style.setProperty('--accent', '#' + subject.colors[1]);
    tile.dataset.subject = subject.id;
    if (active === subject.id) tile.dataset.active = 'true';
    tile.append(portrait(subject, true), element('span', '', subject.name));
    return tile;
  }

  function roster() {
    const page = element('section', 'shield-roster');
    const banner = element('div', 'shield-roster-intro');
    const recorded = available();
    const title = element('div');
    const heading = element('h3', '', 'Enhanced Individual Database');
    heading.tabIndex = -1;
    title.append(element('p', 'shield-kicker', 'CLEARANCE 07 / SECURE NETWORK'), heading);
    const metrics = element('div', 'shield-metrics');
    const activeName = catalog.byId.get(active)?.name || (active === catalog.assembly.script ? 'Avengers' : 'Standby');
    metrics.append(element('span', '', recorded.length + ' TRACKED'),
      element('span', '', session.missing.size ? 'NETWORK COMPROMISED' : 'DATABASE ONLINE'),
      element('span', '', 'SIGNATURE / ' + activeName.toUpperCase()));
    banner.append(title, metrics);
    const actions = element('div', 'shield-actions');
    const randomButton = control('Random enhanced signature', random, 'shield-button shield-primary');
    randomButton.disabled = recorded.length === 0;
    actions.append(randomButton, control('Avengers Assemble', assemble));
    if (session.missing.size || session.snapPending) actions.append(control('Emergency gamma restoration', () => restore(), 'shield-button shield-alert'));
    page.append(banner, actions, element('p', 'shield-scan-readout', session.warning));
    for (const [index, name] of catalog.groups.entries()) {
      const section = element('section', 'shield-team');
      section.append(element('h4', '', name));
      const grid = element('div', 'shield-grid');
      for (const subject of catalog.subjects) {
        if (subject.group === index && (index !== 5 || session.unlocked.has(subject.id))) grid.append(makeTile(subject));
      }
      if (index === 5 && !session.unlocked.has('deadpool')) {
        const corrupt = control('', unlockDeadpool, 'shield-tile shield-corrupt');
        corrupt.append(element('b', '', '▧'), element('span', '', 'CORRUPTED RECORD'));
        grid.append(corrupt);
      }
      section.append(grid);
      page.append(section);
    }
    page.append(control('Reset terminal', reset, 'shield-button shield-quiet'));
    return page;
  }

  function metadata(subject) {
    const file = element('dl', 'shield-metadata');
    for (const [label, content] of [['Identity', subject.identity], ['Classification / origin', subject.origin],
      ['Affiliation', catalog.groups[subject.group]], ['Threat assessment', subject.threat]]) {
      const line = element('div');
      line.append(element('dt', '', label), element('dd', '', content));
      file.append(line);
    }
    return file;
  }

  function spectrum(subject) {
    const sample = element('div', 'shield-spectrum');
    sample.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 24; index++) {
      const bar = element('i');
      bar.style.setProperty('--depth', Math.round(18 + 78 * Math.abs(Math.sin(index * .76 + subject.name.length))) + '%');
      bar.style.setProperty('--offset', (-.12 * index) + 's');
      sample.append(bar);
    }
    return sample;
  }

  function dossier(subject) {
    const page = element('article', 'shield-dossier');
    page.style.setProperty('--accent', '#' + subject.colors[1]);
    const back = control('← Return to database', () => changeScreen('roster'), 'shield-button shield-quiet shield-back');
    const slot = element('div', 'shield-projection');
    slot.append(portrait(subject), element('span', 'shield-reticle'), element('span', 'shield-projection-label', 'OPTICAL RECONSTRUCTION'));
    const report = element('div', 'shield-report');
    const heading = element('h3', '', subject.name);
    heading.tabIndex = -1;
    const number = String(catalog.subjects.indexOf(subject) + 1).padStart(3, '0');
    report.append(element('p', 'shield-kicker', 'INTELLIGENCE FILE / ENH-' + number), heading, metadata(subject));
    report.append(element('h4', '', 'Intelligence summary'), element('p', '', subject.intel));
    report.append(element('h4', '', 'Observed energy signature'), element('p', '', subject.signature), spectrum(subject));
    const controls = element('div', 'shield-replication');
    controls.append(control(subject.id === 'deadpool' ? 'Push the big red button' : 'Initiate signature replication',
      () => activate(subject), 'shield-button shield-primary'));
    const status = element('p', 'shield-signal-status', active === subject.id ? 'SIGNATURE ACTIVE' : '');
    status.setAttribute('role', 'status');
    controls.append(status);
    report.append(controls);
    if (subject.id === 'thanos') {
      const event = element('div', 'shield-stones');
      for (const [name, color] of catalog.stones) {
        const stone = element('span', '', name);
        stone.style.setProperty('--stone', '#' + color);
        if (session.stoneCount > event.children.length) stone.dataset.charged = 'true';
        event.append(stone);
      }
      report.append(event, element('p', 'shield-cosmic-status', session.warning));
    }
    if (subject.id === 'deadpool') {
      page.classList.add('shield-edited');
      report.append(element('del', '', 'Unauthorized edits will be reversed.'),
        control('P.S. Ask about the angry Canadian.', unlockWolverine, 'shield-postscript'));
    }
    const body = element('div', 'shield-profile');
    body.append(slot, report);
    page.append(back, body);
    return page;
  }

  function assembly() {
    const page = element('section', 'shield-assembly');
    const heading = element('h3', '', 'Avengers Assemble');
    heading.tabIndex = -1;
    const list = element('ol', 'shield-assembly-team');
    for (const [index, subject] of catalog.team.entries()) {
      const item = element('li', '', '');
      item.dataset.linked = String(index < session.assembled);
      item.append(portrait(subject, true), element('span', '', subject.name),
        element('b', '', session.missing.has(subject.id) ? 'SIGNAL LOST' : index < session.assembled ? 'ONLINE' : 'PENDING'));
      list.append(item);
    }
    const statue = element('p', 'shield-signal-status', signalMessage || 'ASSEMBLY PROTOCOL AUTHORIZED');
    statue.setAttribute('role', 'status');
    const emblem = element('img', 'shield-assembly-emblem');
    emblem.src = media('avengers-emblem', '.svg');
    emblem.alt = '';
    emblem.hidden = signalMessage !== 'ALL SYSTEMS SYNCHRONIZED';
    page.append(control(session.assemblyRunning ? '← Abort assembly' : '← Return to database', exitAssembly, 'shield-button shield-quiet'),
      element('p', 'shield-kicker', 'AVENGERS INITIATIVE'), heading, list, statue, emblem);
    return page;
  }

  function render() {
    if (view === 'roster') viewport.replaceChildren(roster());
    else if (view === 'assembly') viewport.replaceChildren(assembly());
    else if (view && catalog.byId.has(view)) viewport.replaceChildren(dossier(catalog.byId.get(view)));
  }

  async function ordinary(subject, signal) {
    signalMessage = 'AUTHENTICATING SIGNATURE…';
    setControls();
    cue(subject.style);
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
      if (!muted) audio.stone(index % 6);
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
      if (!muted) audio.stone(index);
      cosmic('INFINITY STONE SYNCHRONIZATION / ' + Math.round(100 * (index + 1) / 6) + '%');
    }
    if (!await delay(catalog.snapAt - catalog.stoneBeat * 5, signal)) return;
    if (!muted) audio.snap();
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
    cue(hulk.style);
    const result = await command(catalog.restore, signal, { clean: hulk });
    if (signal.aborted || !result) return false;
    if (!await delay(catalog.restoreAt - (result === 'live' ? .35 : 0), signal)) return false;
    if (!muted) audio.snap();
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
      for (const [index, subject] of catalog.team.entries()) {
        if (index && !await delay(catalog.beat - (index === 1 && result === 'live' ? .35 : 0), signal)) return;
        session.assembled = index + 1;
        signalMessage = '';
        cue(subject.style);
        const item = viewport.querySelectorAll('.shield-assembly-team li')[index];
        item.dataset.linked = 'true';
        item.querySelector('b').textContent = 'ONLINE';
      }
      if (!await delay(catalog.beat, signal)) return;
      if (!muted) audio.stone(5);
      signalMessage = 'ALL SYSTEMS SYNCHRONIZED';
    }
    session.assemblyRunning = false;
    const focused = viewport.querySelector('.shield-assembly > button') === document.activeElement;
    render();
    if (focused) viewport.querySelector('.shield-assembly > button').focus();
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
    cue('hijack');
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
      missing: new Set(), unlocked: new Set(), clearTo: null, stoneCount: 0, warning: '', accessAttempts: 0,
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
    const emblem = element('img');
    emblem.src = media('shield');
    emblem.alt = '';
    const heading = element('h3', '', 'Secure network');
    const line = element('p', 'shield-kicker', 'ESTABLISHING ENCRYPTED CONNECTION…');
    line.setAttribute('role', 'status');
    const skip = control('Skip sequence', () => {
      stopSequence();
      changeScreen('roster');
    });
    page.append(emblem, heading, line, skip);
    viewport.replaceChildren(page);
    skip.focus();
    for (const [index, message] of ['VERIFYING SECURITY CLEARANCE…', 'SYNCHRONIZING INTELLIGENCE RECORDS…', 'ACCESS GRANTED'].entries()) {
      if (!await delay(.74, signal)) return;
      if (!muted) audio.stone(index * 2);
      line.textContent = message;
    }
    if (await delay(.4, signal)) changeScreen('roster');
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
      if (!openedOnce && !reduceMotion.matches) {
        openedOnce = true;
        if (!muted) audio.stone(0);
        boot(signal);
      } else changeScreen('roster');
    } catch {
      if (!signal.aborted) viewport.replaceChildren(element('p', 'shield-loading', 'Database unavailable. Close and reopen S.H.I.E.L.D. to retry.'));
    }
  };
}
