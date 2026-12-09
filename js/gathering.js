import { getStored, setStored } from './storage.js';
import { initTreePreview } from './tree-preview.js';
import { gatheringAudio } from './gathering-audio.js';
import { saberMotion } from './gathering-motion.js';
import { addPreviewClash, abilities, blades, crystals, defaultSaber, gatheringEffect, makeSaberPreview, newSaber, sequences, validSaber } from './gathering-preview.js';

const componentNames = ['Emitter', 'Upper sleeve', 'Activation switch', 'Lower sleeve', 'Pommel'];
const families = ['Peace and Justice', 'Power and Control', 'Elemental Nature', 'Protection and Defense'];
const strikes = { horizontal: 'Side slash', vertical: 'Rising slash', thrust: 'Thrust', block: 'Block' };
const presets = [
  ['Anakin Skywalker', 'blue', 'single', [0, 0, 1, 0, 0]],
  ['Luke Skywalker', 'green', 'single', [3, 0, 0, 0, 0]],
  ['Darth Vader', 'red', 'single', [1, 1, 0, 1, 1]],
  ['Darth Maul', 'red', 'double', [1, 1, 1, 1, 3]],
  ['Kylo Ren', 'red', 'crossguard', [3, 1, 3, 2, 1]],
  ['Mace Windu', 'purple', 'single', [0, 3, 0, 1, 3]],
  ['Ahsoka Tano', 'white', 'dual', [3, 2, 2, 0, 3], 'white'],
  ['The Darksaber', 'black', 'single', [1, 3, 1, 1, 0]],
  ['Count Dooku', 'red', 'single', [0, 1, 3, 0, 3]],
];
const time = () => performance.now() / 1000;
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');

function control(label, action, title) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (title) button.title = title;
  button.addEventListener('click', action);
  return button;
}

function savedSabers() {
  try {
    const items = JSON.parse(getStored('gathering_collection'));
    if (Array.isArray(items)) return items.filter(item => typeof item?.name === 'string' && item.name.length <= 40 && validSaber(item.config));
  } catch { /* A malformed collection can be replaced with a new save. */ }
  return [];
}

export function makeGathering(dialog, tree) {
  const $ = id => dialog.querySelector('#gathering-' + id);
  const view = initTreePreview($('tree'));
  const sound = gatheringAudio();
  const state = { sabers: [newSaber(), newSaber({ ...defaultSaber, crystal: 'red' })], duel: false, slot: 0, events: [], revision: 0 };
  const preview = { ...gatheringEffect, preview: makeSaberPreview(state) };
  const paused = { script: 'stop' };
  const keys = { ArrowLeft: ['horizontal', -1], ArrowRight: ['horizontal', 1], ArrowUp: ['vertical', 1], ArrowDown: ['vertical', -1], KeyT: ['thrust', 1], KeyB: ['block', 1] };
  let mode = 'build', audioOn = getStored('gathering_sound') !== 'off', motion = false, sensorReady = false;
  let session, enrollment, release, queued = [], sending, heartbeat, frames, sessionGeneration = 0;
  let sensorTimeout, lastMotionSound = 0, lastUpright = 0, lastAction = -Infinity;
  let sealPresses = 0, saved = savedSabers(), pointer;
  let motionRun = 0, classify;
  const saber = () => state.sabers[state.slot];

  function setMode(next) {
    mode = next;
    dialog.dataset.mode = mode;
    for (const button of dialog.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    for (const panel of dialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== mode;
    if (mode === 'duel') {
      state.duel = true;
      if (!session?.data.duel) send({ command: 'duel' });
    }
    update();
  }

  function feedback(text) { $('feedback').textContent = text; }

  function update(redraw = true) {
    const { active, config } = saber();
    const [crystal, hue] = crystals[config.crystal];
    const viewHue = config.crystal === 'black' ? 'c7d1ea' : hue;
    dialog.style.setProperty('--blade', '#' + viewHue);
    dialog.style.setProperty('--blade-secondary', '#' + (config.secondary === 'black' ? 'c7d1ea' : crystals[config.secondary][1]));
    $('model').toggleAttribute('data-active', active);
    $('model').dataset.blade = config.blade;
    $('model').dataset.crystal = config.crystal;
    $('drag').toggleAttribute('data-enabled', active || Boolean($('armed').value && mode === 'force'));
    $('color-name').textContent = crystal + (config.blade === 'dual' ? ' / ' + crystals[config.secondary][0] : '');
    $('configuration').textContent = blades[config.blade];
    $('blade-status').textContent = active ? 'Blade ignited' : 'Crystal resonance';
    $('ignite').textContent = active ? 'Retract saber' : 'Ignite saber';
    $('secondary-field').hidden = config.blade !== 'dual';
    $('secondary').value = config.secondary;
    $('sound').setAttribute('aria-pressed', String(audioOn));
    $('motion').setAttribute('aria-pressed', String(motion));
    $('motion').textContent = motion ? 'Disable motion' : 'Enable motion';
    $('motion-status').textContent = motion ? (sensorReady ? 'Motion active · hold the phone upright to lift the light.' : 'Waiting for motion sensors…')
      : window.isSecureContext ? 'Open Wield to swing, swipe, or use the strike buttons.' : 'Motion needs HTTPS. Wield supports swipes and buttons.';
    $('slot').value = state.slot;
    $('slot').disabled = Boolean(session || enrollment);
    $('join').textContent = session ? 'Leave tree' : enrollment ? 'Joining…' : 'Join tree';
    $('join').disabled = Boolean(enrollment);
    $('duel-status').textContent = session?.data.occupied[1 - state.slot] ? 'Both stations online.'
      : session ? 'Waiting for Player ' + (2 - state.slot) + '.' : 'Local preview. Join the tree to invite another player.';
    $('legends').hidden = getStored('gathering_legends') !== 'open';
    $('archives').hidden = getStored('gathering_archives') !== 'open';
    $('sequences').querySelector('[data-purify]').disabled = config.crystal !== 'red';
    for (const button of $('crystals').children) button.setAttribute('aria-pressed', String(button.dataset.value === config.crystal));
    for (const button of $('blades').children) button.setAttribute('aria-pressed', String(button.dataset.value === config.blade));
    for (const [index, value] of config.parts.entries()) {
      $('parts').querySelectorAll('select')[index].value = value;
      for (const hilt of $('model').querySelectorAll('.gathering-hilt')) hilt.children[index].dataset.style = value;
    }
    if (redraw) refreshPreview();
  }

  function refreshPreview() {
    state.revision++;
    if (!session?.live) view.setFrame(undefined);
  }

  function configure(config) {
    saber().config = config;
    send({ command: 'config', config });
    update();
  }

  function selections(container, entries, select) {
    for (const [value, description] of Object.entries(entries)) {
      const [label, , title] = typeof description === 'string' ? [description] : description;
      const button = control(label, () => select(value), title);
      button.dataset.value = value;
      if (container === $('crystals')) {
        const gem = document.createElement('i');
        gem.setAttribute('aria-hidden', 'true');
        gem.style.setProperty('--crystal', '#' + description[1]);
        button.prepend(gem);
      }
      container.append(button);
    }
  }

  function setIgnition(active, display = false) {
    const entry = saber();
    sound.unlock();
    if (active !== entry.active) {
      entry.active = active;
      entry.changed = time();
      entry.upright = 0;
      sound.cue(active ? 'ignite' : 'retract');
    }
    sound.hum(active, 0, entry.config.parts[3]);
    if (active) unlockLegends();
    if (display) {
      state.duel = false;
      state.events = [];
      feedback(session ? 'Setting the tree to display mode.' : 'Display mode is running in the preview.');
    }
    send({ command: display ? 'display' : active ? 'ignite' : 'retract' });
    update();
  }

  function unlockLegends() {
    if (getStored('gathering_legends') === 'open') return;
    setStored('gathering_legends', 'open');
    feedback('Legendary sabers unlocked in the workshop.');
  }

  function trigger(kind, { direction = 1, strength = .72 } = {}) {
    const now = time();
    if (now - lastAction < .21) return;
    const ability = abilities[kind];
    const sequence = sequences[kind];
    if (!ability && !sequence && !saber().active) {
      feedback('Ignite your saber to send a strike.');
      return;
    }
    if (kind === 'purify' && saber().config.crystal !== 'red') return;
    lastAction = now;
    const entry = saber();
    const event = { kind, time: now, direction, strength, crystal: entry.config.crystal, slot: state.slot,
      duel: state.duel, limit: ability?.[1] || sequence?.[1] || 1.28 };
    if (sequence) state.events = state.events.filter(item => !Object.hasOwn(sequences, item.kind));
    if (state.duel && !ability && !sequence) addPreviewClash(state.events, event);
    state.events = [...state.events, event].slice(-8);
    if (kind === 'bleed' || kind === 'purify') entry.config = { ...entry.config, crystal: kind === 'bleed' ? 'red' : 'white' };
    send({ command: ability ? 'force' : sequence ? 'sequence' : 'gesture', kind, direction, strength });
    sound.unlock();
    sound.cue(kind, strength);
    const label = kind === 'horizontal' && direction < 0 ? 'Left slash' : kind === 'vertical' && direction < 0 ? 'Falling slash' : strikes[kind];
    feedback(ability?.[0] || sequence?.[0] || label);
    if (!ability && !sequence && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const angle = (kind === 'vertical' ? 13 : kind === 'horizontal' ? 32 : 8) * direction;
      $('model').animate([{ rotate: '0deg' }, { rotate: angle + 'deg' }, { rotate: '0deg' }], { duration: 390, easing: 'ease-out' });
    }
    update();
  }

  function gesture(input) {
    const armed = mode === 'force' && $('armed').value;
    if (armed) $('armed').value = '';
    trigger(armed || input.kind, input);
  }

  function onMotion(event) {
    if (document.hidden || !dialog.open) return;
    const now = performance.now();
    const result = classify(event, now);
    if (!result) return;
    if (!sensorReady) {
      sensorReady = true;
      clearTimeout(sensorTimeout);
      update(false);
    }
    if (mode === 'build' || (!saber().active && !(mode === 'force' && $('armed').value))) return;
    if (now - lastMotionSound > 75) {
      lastMotionSound = now;
      sound.hum(saber().active, result.energy, saber().config.parts[3]);
    }
    if (result.upright && now - lastUpright > 970 && saber().active) {
      saber().upright = time() + 1.8;
      lastUpright = now;
      send({ command: 'upright' });
    }
    if (result.strike) gesture(result.strike);
  }

  function stopMotion() {
    motionRun++;
    window.removeEventListener('devicemotion', onMotion);
    clearTimeout(sensorTimeout);
    motion = sensorReady = false;
  }

  async function enableMotion() {
    if (motion) {
      stopMotion();
      sound.hum(saber().active);
      update(false);
      return;
    }
    if (!window.isSecureContext || !window.DeviceMotionEvent) {
      $('motion-status').textContent = 'Motion is unavailable here. Swipe or use the strike buttons.';
      return;
    }
    sound.unlock();
    const run = ++motionRun;
    try {
      if (typeof DeviceMotionEvent.requestPermission === 'function' && await DeviceMotionEvent.requestPermission() !== 'granted') {
        if (run === motionRun) $('motion-status').textContent = 'Motion access was denied. Swipe or use the strike buttons.';
        return;
      }
    } catch {
      if (run === motionRun) $('motion-status').textContent = 'Motion access was unavailable. Swipe or use the strike buttons.';
      return;
    }
    if (run !== motionRun || !dialog.open) return;
    classify = saberMotion();
    motion = true;
    if (mode === 'build') setMode('wield');
    window.addEventListener('devicemotion', onMotion, { passive: true });
    update(false);
    sensorTimeout = setTimeout(() => {
      if (sensorReady) return;
      stopMotion();
      update(false);
      $('motion-status').textContent = 'No motion data received. Swipe or use the strike buttons.';
    }, 3300);
  }

  function reportTreeError(error) {
    const status = error.status;
    $('tree-status').textContent = status === 409 ? 'Station unavailable. Try the other station or join again.' :
      status === 404 ? 'The tree needs the Day 10 controller update. Preview is available.' :
        status === 401 ? 'Sign in to the tree again to join.' : 'Could not reach the workshop on the tree. Preview is available.';
  }

  async function joinTree() {
    if (session) return leaveTree('Station released. The tree keeps playing.');
    const connection = tree();
    if (!connection) {
      $('tree-status').textContent = 'Sign in with Connect tree in the controller, then reopen the workshop.';
      return;
    }
    const generation = ++sessionGeneration;
    const slot = state.slot;
    const payload = { slot, token: token() };
    const config = saber().config;
    enrollment = Promise.resolve(release).then(() => {
      if (sessionGeneration !== generation || !dialog.open) return null;
      return connection.command({ ...payload, command: 'join', config });
    });
    update(false);
    try {
      const data = await enrollment;
      if (!data) return;
      if (sessionGeneration !== generation || !dialog.open) {
        connection.command({ ...payload, epoch: data.epoch, command: 'leave' }).catch(() => {});
        return;
      }
      session = { connection, payload: { ...payload, epoch: data.epoch }, data, live: false };
      connection.playing();
      const desiredDuel = state.duel;
      state.duel = data.duel;
      $('tree-status').textContent = connection.name + ' · Player ' + (slot + 1);
      if (saber().config !== config) send({ command: 'config', config: saber().config });
      if (saber().changed !== null && saber().active !== data.active[slot]) send({ command: saber().active ? 'ignite' : 'retract' });
      else if (data.active[slot] && !saber().active) {
        saber().active = true;
        saber().changed = time() - 2;
        unlockLegends();
      }
      if (desiredDuel && !data.duel) {
        state.duel = true;
        send({ command: 'duel' });
      }
      poll(generation);
      heartbeat = setInterval(() => { if (!document.hidden) send({ command: 'sync' }); }, 1800);
    } catch (error) {
      if (sessionGeneration === generation) reportTreeError(error);
    } finally {
      enrollment = undefined;
      if (dialog.open) update(false);
    }
  }

  function send(intent) {
    if (!session) return;
    if (intent.command === 'sync' && (sending || queued.length)) return;
    if (intent.command === 'upright' && queued.some(item => item.command === 'upright')) return;
    const momentary = ['gesture', 'force', 'sequence', 'upright'].includes(intent.command);
    queued.push({ ...intent, expires: momentary ? time() + 1.4 : Infinity });
    flush();
  }

  async function flush() {
    if (!session || sending || !queued.length) return;
    const current = session;
    const { expires, ...intent } = queued.shift();
    if (expires < time()) return flush();
    const request = current.connection.command({ ...current.payload, ...intent });
    sending = request;
    try {
      const data = await request;
      if (current !== session) return;
      current.data = data;
      if (!queued.some(item => item.command === 'duel' || item.command === 'display')) state.duel = data.duel;
      if (intent.command === 'display') feedback('Display mode is running on the tree.');
      update(false);
    } catch (error) {
      if (current === session) {
        leaveTree(undefined, false);
        reportTreeError(error);
      }
    } finally {
      if (sending === request) sending = undefined;
      flush();
    }
  }

  async function poll(generation) {
    const current = session;
    if (!current || sessionGeneration !== generation) return;
    if (!document.hidden) {
      try {
        const data = await current.connection.frame();
        if (current !== session) return;
        if (data?.length === current.connection.count * 3) {
          current.live = true;
          $('feed').textContent = 'Live tree';
          view.setFrame(data);
        }
      } catch {
        if (current !== session) return;
        current.live = false;
        $('feed').textContent = 'Preview';
        view.setFrame(undefined);
      }
    }
    frames = setTimeout(() => poll(generation), 125);
  }

  function leaveTree(message, finish = true) {
    const current = session;
    const pending = sending;
    const finalChanges = finish ? queued.filter(item => ['config', 'ignite', 'retract', 'display'].includes(item.command)) : [];
    session = sending = undefined;
    sessionGeneration++;
    clearInterval(heartbeat);
    clearTimeout(frames);
    queued = [];
    if (current) {
      release = Promise.resolve(pending).catch(() => {}).then(async () => {
        for (const { expires, ...intent } of finalChanges) await current.connection.command({ ...current.payload, ...intent });
      }).catch(() => {}).then(() => current.connection.command({ ...current.payload, command: 'leave' })).catch(() => {});
    }
    $('feed').textContent = 'Preview';
    if (message) $('tree-status').textContent = message;
    update();
  }

  function drawCollection() {
    $('saved').replaceChildren(...saved.map((item, index) => {
      const row = document.createElement('div');
      row.className = 'gathering-saved-row';
      const load = control(item.name, () => {
        configure(item.config);
        $('name').value = item.name;
        feedback(item.name + ' loaded.');
      });
      const remove = control('Remove', () => {
        saved.splice(index, 1);
        storeCollection();
        $('name').focus();
      });
      remove.setAttribute('aria-label', 'Remove ' + item.name);
      row.append(load, remove);
      return row;
    }));
  }

  function storeCollection() {
    const persisted = setStored('gathering_collection', JSON.stringify(saved));
    $('storage-status').textContent = persisted ? '' : 'Browser storage unavailable. This collection lasts until you reload.';
    drawCollection();
  }

  selections($('crystals'), crystals, crystal => configure({ ...saber().config, crystal }));
  selections($('blades'), blades, blade => configure({ ...saber().config, blade }));
  for (const [value, [name]] of Object.entries(crystals)) $('secondary').add(new Option(name, value));
  $('secondary').onchange = () => configure({ ...saber().config, secondary: $('secondary').value });
  for (const [index, name] of componentNames.entries()) {
    const label = document.createElement('label');
    const select = document.createElement('select');
    label.textContent = name;
    for (const [value, family] of families.entries()) select.add(new Option(family, value));
    select.onchange = () => {
      const parts = [...saber().config.parts];
      parts[index] = Number(select.value);
      configure({ ...saber().config, parts });
    };
    label.append(select);
    $('parts').append(label);
  }
  $('armed').add(new Option('No ability armed', ''));
  for (const [id, [name, , title]] of Object.entries(abilities)) {
    $('armed').add(new Option(name, id));
    $('abilities').append(control(name, () => trigger(id), title));
  }
  $('armed').onchange = () => update(false);
  for (const [id, [name]] of Object.entries(sequences)) {
    const button = control(name, () => trigger(id), id === 'purify' ? 'Requires a red crystal' : undefined);
    if (id === 'purify') button.dataset.purify = '';
    $('sequences').append(button);
  }
  for (const [name, crystal, blade, parts, secondary = 'cyan'] of presets) {
    $('presets').append(control(name, () => { configure({ crystal, secondary, blade, parts }); feedback(name + ' preset loaded.'); }));
  }
  for (const panel of dialog.querySelectorAll('[data-strikes]')) {
    for (const [id, name] of Object.entries(strikes)) panel.append(control(name, () => trigger(id)));
  }
  for (const button of dialog.querySelectorAll('[data-mode]')) button.onclick = () => setMode(button.dataset.mode);
  $('ignite').onclick = () => setIgnition(!saber().active);
  $('display').onclick = () => setIgnition(true, true);
  $('motion').onclick = enableMotion;
  $('join').onclick = joinTree;
  $('slot').onchange = () => {
    state.slot = Number($('slot').value);
    if (state.slot === 1) setMode('duel');
    sound.hum(saber().active);
    update();
  };
  $('sound').onclick = () => {
    audioOn = !audioOn;
    setStored('gathering_sound', audioOn ? 'on' : 'off');
    sound.enable(audioOn);
    sound.unlock();
    sound.hum(saber().active);
    update(false);
  };
  $('save').onsubmit = event => {
    event.preventDefault();
    const name = $('name').value.trim();
    if (!name) return;
    const index = saved.findIndex(item => item.name === name);
    const item = { name, config: saber().config };
    if (index === -1) saved.unshift(item);
    else saved[index] = item;
    storeCollection();
    feedback(name + ' saved.');
  };
  $('seal').onclick = () => {
    if (++sealPresses >= 5 || getStored('gathering_archives') === 'open') {
      setStored('gathering_archives', 'open');
      setMode('build');
      $('archives').open = true;
      $('archives').querySelector('summary').focus();
      feedback('Hidden transmissions unlocked.');
    }
  };

  $('drag').onpointerdown = event => {
    if (mode === 'build' || event.button !== 0 || pointer) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    $('drag').setPointerCapture(event.pointerId);
  };
  $('drag').onpointerup = event => {
    if (pointer?.id !== event.pointerId) return;
    const start = pointer;
    pointer = undefined;
    const x = event.clientX - start.x, y = start.y - event.clientY;
    const distance = Math.hypot(x, y);
    if (distance < 24) return;
    const across = Math.abs(x) >= Math.abs(y);
    gesture({ kind: across ? 'horizontal' : 'vertical', direction: Math.sign(across ? x : y),
      strength: Math.min(1, .42 + distance / Math.max(130, event.timeStamp - start.time) * .55) });
  };
  $('drag').onpointercancel = $('drag').onlostpointercapture = () => { pointer = undefined; };
  dialog.addEventListener('keydown', event => {
    if (event.target.matches('input, select, button, summary') || event.repeat) return;
    if (event.code === 'Space') { event.preventDefault(); setIgnition(!saber().active); }
    const binding = keys[event.code];
    if (binding && mode !== 'build') { event.preventDefault(); gesture({ kind: binding[0], direction: binding[1] }); }
  });
  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) return;
    sound.hum(!document.hidden && saber().active);
    if (!document.hidden) send({ command: 'sync' });
  });
  $('close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    leaveTree();
    stopMotion();
    sound.hum(false);
    view.setEffect(paused);
    state.events = [];
  });
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });
  sound.enable(audioOn);
  drawCollection();

  return () => {
    if (dialog.open) return;
    const { count, layout } = tree(true);
    view.setPixelCount(count);
    if (layout) view.setLayout(layout);
    state.sabers = state.sabers.map(entry => newSaber(entry.config));
    $('armed').value = '';
    $('tree-status').textContent = tree() ? 'Join the selected tree or build in the preview.' : 'Preview mode · sign in to use a physical tree.';
    feedback('');
    setMode(state.slot === 1 ? 'duel' : 'build');
    dialog.showModal();
    view.setEffect(preview);
  };
}
