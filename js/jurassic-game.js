import { catalog, clamp, parkMedia } from './jurassic-world.js';
import { attackBeat, cameras, connections, controlTravel, customNight, difficulties, durations, nights, nightShift, nightSpecies,
  scenarios, standardCustom, standardMinutes } from './jurassic-shifts.js';
import { calls } from './jurassic-orientation.js';
import { jurassicAudio } from './jurassic-audio.js';
import { cameraSweep, dossierArt, nightArt, nightCamera, preloadNight, strikeArt, thresholdArt } from './jurassic-night-visuals.js';
import { getStored, setStored } from './storage.js';

const defaults = { difficulty: 'standard', minutes: standardMinutes, intro: true, tree: true, treeBrightness: .6,
  captions: true, reduced: false, audio: true, menuMusic: true, volume: .8, seed: '', custom: standardCustom };
const fieldNotes = {
  rex: 'The subject stopped outside the south outpost when its generator tripped. It remained by the wall for eleven minutes. The scrape on the exterior housing sits above the doorframe.',
  raptor: 'Personnel found three fresh claw marks below the west shutter after a routine head count. All three were on the interior face of the steel.',
  dilophosaurus: 'Maintenance logged a film on the east service camera after lights-out. Audio from the bay still picked up a call after the animal stopped appearing on video.',
  carnotaurus: 'Freight tunnel footage shows the subject withdrawing into the dark whenever the camera turns. The last intact frame places it just past the loading stripe.',
};
const audioKeys = ['carnotaurus', 'generator', 'metal', 'breath', 'dilophosaurus', 'frill', 'helicopter', 'shutdown', 'thunder',
  'night-menu', 'night-island-tape', 'night-shutter-down', 'night-shutter-up', 'failed',
  'night-crt-on', 'night-crt-off', 'night-crt-switch', 'night-office-fan', 'night-rex-run',
  'night-field-impact', 'night-field-hit', 'night-signal-loss', 'footstep', 'rex', 'raptor', 'relay', 'static', 'gate',
  'night-brownout', 'night-pulse', 'night-drift', 'night-daybreak', 'night-room-tone', 'night-hall-shock',
  'night-death-raptor', 'night-death-dilophosaurus', 'night-death-carnotaurus', 'night-death-rex'];
const lightingPriority = { thunder: 20, shutter: 30, observation: 30, footstep: 70, charge: 70, reveal: 80, impact: 90 };
// Eye centers on the full corridor photos before the doorway clips them.
const thresholdEyes = { rex: [221, 232] };
const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const press = (control, value) => control.setAttribute('aria-pressed', String(value));
const soundDirection = side => side === 'west' ? -.83 : side === 'east' ? .83 : 0;
const nightLabel = night => night === customNight ? 'Custom Night' : night === nights.length ? 'Night 6 · Overtime' : 'Night ' + night;
const tapeTime = elapsed => {
  const seconds = Math.floor(elapsed);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
};

function readSettings() {
  try {
    const saved = { ...defaults, ...JSON.parse(getStored('jurassic-night') || '{}') };
    saved.minutes = durations.includes(saved.minutes) ? saved.minutes : defaults.minutes;
    saved.difficulty = Object.hasOwn(difficulties, saved.difficulty) ? saved.difficulty : defaults.difficulty;
    saved.custom = Object.fromEntries(Object.entries(standardCustom).map(([key, value]) => {
      const level = Number(saved.custom?.[key] ?? value);
      return [key, Number.isFinite(level) ? clamp(Math.floor(level), 0, 20) : value];
    }));
    saved.treeBrightness = Number.isFinite(saved.treeBrightness) ? clamp(saved.treeBrightness) : defaults.treeBrightness;
    return saved;
  } catch {
    return { ...defaults, custom: { ...standardCustom } };
  }
}

function treeBridge(getConnection, update, restore) {
  let owner, join, leave = Promise.resolve(), desired, enabled = false, request, heartbeat, sent, retry;
  let backoff = 1800;
  let generation = 0;
  async function send(station, payload) {
    const { phaseAt, effectAt, ...message } = payload;
    const started = performance.now();
    if (message.command === 'night') {
      const arrival = started + Math.min(350, (station.rtt ?? 0) / 2);
      message.phaseAge = clamp(Math.max(0, arrival - phaseAt) / 1000, 0, 1500);
      message.effectAge = clamp(Math.max(0, arrival - effectAt) / 1000, 0, 1500);
      message.compact = true;
    }
    const response = await station.link.command({ ...message, token: station.token });
    if (message.command === 'night') {
      const elapsed = performance.now() - started;
      station.rtt = station.rtt === undefined ? elapsed : station.rtt * .7 + elapsed * .3;
    }
    return response;
  }

  function handleFailure(error) {
    if (error.status === 400 || error.status === 404) update('Tree controller update required');
    else if (error.status === 401 || error.status === 403) update('Sign in again to reconnect the tree');
    else if (error.status === 409 && !error.message.includes('link expired')) update('Tree is busy · reconnect when available');
    else {
      update('Tree connection interrupted · reconnecting');
      if (enabled && !retry) {
        retry = setTimeout(() => { retry = undefined; connect(); }, backoff);
        backoff = Math.min(9500, backoff * 1.7);
      }
    }
  }

  function flush(force = false) {
    if (!owner || !desired || request) return;
    const message = JSON.stringify(desired);
    if (message === sent && !force) return;
    const station = owner;
    request = send(station, desired);
    request.then(() => { sent = message; }).catch(error => {
      if (station !== owner) return;
      disconnect();
      handleFailure(error);
    }).finally(() => {
      request = null;
      if (owner && sent !== JSON.stringify(desired)) flush();
    });
  }

  function connect(explicit = false) {
    if (!enabled || owner || join || !desired) return;
    clearTimeout(retry);
    retry = undefined;
    const link = getConnection();
    if (!link) {
      update(explicit ? 'Sign in to a tree in TreeController' : 'Local play · no tree connected');
      return;
    }
    const run = generation;
    const station = { link, token: Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('') };
    update('Connecting to ' + link.name + '…');
    join = (async () => {
      let joined = false;
      try {
        await leave;
        if (run !== generation) return;
        await send(station, { command: 'join' });
        joined = true;
        if (run !== generation) return;
        const payload = desired;
        await send(station, payload);
        if (run !== generation) return;
        owner = station;
        sent = JSON.stringify(payload);
        backoff = 1800;
        link.playing();
        update('LEDs synced · ' + link.name);
        heartbeat = setInterval(() => flush(true), 2800);
        flush();
      } catch (error) {
        if (run === generation) handleFailure(error);
      } finally {
        if (joined && owner !== station) {
          await send(station, { command: 'leave' }).catch(() => {});
          await restore?.();
        }
        join = null;
        if (enabled && run !== generation) connect();
      }
    })();
  }

  function disconnect() {
    generation++;
    clearInterval(heartbeat);
    clearTimeout(retry);
    retry = undefined;
    const station = owner;
    owner = null;
    if (station) leave = (request || Promise.resolve()).catch(() => {}).then(async () => {
      await send(station, { command: 'leave' }).catch(() => {});
      await restore?.();
    });
  }

  return {
    connect,
    enable(on) {
      if (on === enabled) return;
      enabled = on;
      if (on) connect();
      else { disconnect(); update('Physical tree lighting off'); }
    },
    update(state) { desired = state; flush(); },
  };
}

export function makeParkGame(dialog, getConnection, { exit, restore }) {
  const get = id => dialog.querySelector('#jg-' + id);
  const put = (id, value) => { const node = get(id); if (node.textContent !== value) node.textContent = value; };
  const hide = (id, value) => { get(id).hidden = value; };
  const settings = readSettings();
  const debug = new URLSearchParams(location.search).get('nightDebug') === '1';
  const audio = jurassicAudio();
  const stage = get('stage'), office = get('office'), panorama = get('pan'), monitor = get('monitor');
  stage.style.setProperty('--monitor-rise', controlTravel.raise + 's');
  stage.style.setProperty('--monitor-lower', controlTravel.lower + 's');
  const cameraButtons = new Map(), levelButtons = new Map(), durationButtons = new Map(), customInputs = new Map(), nightButtons = [];
  const lightButtons = [...dialog.querySelectorAll('[data-light]')];
  const shutterButtons = [...dialog.querySelectorAll('[data-shutter]')];
  const lookButtons = [...dialog.querySelectorAll('[data-look]')];
  const openings = [...dialog.querySelectorAll('[data-entrance]')];
  const watchWindows = [...dialog.querySelectorAll('[data-window]')];
  const wallPanels = [...dialog.querySelectorAll('[data-panel]')];
  const tree = treeBridge(getConnection, message => put('tree-status', message), restore);
  const usage = Array.from({ length: 6 }, () => get('usage').appendChild(element('i', '')));
  const svg = 'http://www.w3.org/2000/svg';
  const supplemental = new Set(['spinosaurus', 'carnotaurus', 'compy', 'mosasaurus', 'ankylosaurus', 'pteranodon']);
  const mass = { rex: '7–9 t', raptor: '150–200 kg', dilophosaurus: '350–450 kg', triceratops: '6–9 t', brachiosaurus: '30–45 t',
    gallimimus: '400–500 kg', parasaurolophus: '2–3 t', stegosaurus: '3–5 t', ankylosaurus: '5–8 t', spinosaurus: '6–9 t',
    carnotaurus: '1–2 t', compy: '2–4 kg', pteranodon: '20–40 kg', mosasaurus: '10–15 t' };
  let screen = 'home', model, current, free = false, paused = false, sandbox = false;
  let animation = 0, last = 0, pan = .5, panTarget = .5, activePointer, swipe, handleSwipe, suppressHandleClick = false;
  let serial = 0, overlay, result, archive, archivePromise, selectedRecord, cameraRenderer;
  let cleared = clamp(Math.floor(Number(getStored('jurassic-night-cleared'))) || 0, 0, nights.length);
  let savedNight = clamp(Math.floor(Number(getStored('jurassic-night-continue'))) || (cleared ? cleared + 1 : 0),
    0, Math.min(cleared + 1, nights.length));
  let customCleared = getStored('jurassic-night-custom-cleared') === 'true';
  let selectedNight = savedNight || 1, call;
  const outputLog = [];
  let menuStatic;
  const lightKeys = new Map();
  let displayedPhase = '', displayedMonitor, lastTree, renderedTime;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => settings.reduced || reducedMotion.matches;
  const save = () => setStored('jurassic-night', JSON.stringify(settings));
  function logOutput(type, detail) {
    if (!debug || screen !== 'shift') return;
    if (outputLog.length >= 60) outputLog.shift();
    outputLog.push({ at: current?.time, type, detail });
  }

  function makeButton(label, action, description) {
    const button = element('button', label);
    button.type = 'button';
    if (description) button.append(element('small', description));
    if (action) button.addEventListener('click', action);
    return button;
  }

  function bindTap(control, action) {
    let touch, recent;
    control.addEventListener('pointerdown', event => {
      if (event.pointerType === 'touch') touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    control.addEventListener('pointerup', event => {
      if (touch?.id !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - touch.x, event.clientY - touch.y);
      touch = null;
      if (moved > 16) return;
      recent = { at: performance.now(), x: event.clientX, y: event.clientY };
      action();
    });
    control.addEventListener('pointercancel', () => { touch = null; });
    control.addEventListener('click', event => {
      const duplicate = recent && event.detail && performance.now() - recent.at < 650
        && Math.hypot(event.clientX - recent.x, event.clientY - recent.y) < 25;
      const fromTouch = event.pointerType === 'touch' || duplicate;
      recent = null;
      if (!fromTouch) action();
    });
  }

  for (const side of ['west', 'east']) {
    const checkpoint = cameras.find(camera => camera.id === side);
    const route = document.createElementNS(svg, 'line');
    route.setAttribute('class', 'jg-office-route');
    for (const [key, value] of Object.entries({ x1: checkpoint.x, y1: checkpoint.y, x2: 49, y2: 93 })) route.setAttribute(key, value);
    get('roads').append(route);
  }

  for (const camera of cameras) {
    const button = makeButton(camera.number);
    bindTap(button, () => interact('view', camera.id));
    button.style.setProperty('--x', camera.x + '%');
    button.style.setProperty('--y', camera.y + '%');
    button.dataset.channel = camera.id;
    button.title = button.ariaLabel = 'Camera ' + camera.number + ' · ' + camera.name;
    get('map').append(button);
    const controls = [button];
    cameraButtons.set(camera.id, controls);
    if (camera.id === 'pen' || camera.id === 'rex') {
      const label = makeButton('');
      const name = camera.id === 'rex' ? 'T. rex isolation' : 'Transfer compound';
      label.append(element('b', camera.number), element('span', name));
      label.ariaLabel = button.ariaLabel;
      bindTap(label, () => interact('view', camera.id));
      get('containment-cameras').append(label);
      controls.push(label);
    }
    for (const adjacent of connections[camera.id]) {
      const other = cameras.find(item => item.id === adjacent);
      if (!other || other.number < camera.number) continue;
      const line = document.createElementNS(svg, 'line');
      for (const [key, value] of Object.entries({ x1: camera.x, y1: camera.y, x2: other.x, y2: other.y })) line.setAttribute(key, value);
      line.dataset.ends = camera.id + ' ' + other.id;
      get('roads').append(line);
    }
  }

  for (const [key, level] of Object.entries(difficulties)) {
    const button = makeButton(level.label, () => { settings.difficulty = key; save(); renderSettings(); }, level.hint);
    get('levels').append(button);
    levelButtons.set(key, button);
  }
  for (const minutes of durations) {
    const button = makeButton(minutes + 'm', () => { settings.minutes = minutes; save(); renderSettings(); });
    get('durations').append(button);
    durationButtons.set(minutes, button);
  }
  for (const [index, night] of nights.entries()) {
    const button = makeButton(index === nights.length - 1 ? 'Overtime' : 'Night ' + (index + 1),
      () => { selectedNight = index + 1; renderSettings(); }, night.name);
    get('roster').append(button);
    nightButtons.push(button);
  }
  const customButton = makeButton('Custom Night', () => { selectedNight = customNight; renderSettings(); });
  get('roster').append(customButton);
  for (const [key, name] of Object.entries(nightSpecies)) {
    const row = element('label', '');
    row.className = 'jg-setting-row';
    const input = element('input', '');
    Object.assign(input, { type: 'number', min: 0, max: 20, step: 1 });
    input.onchange = () => {
      if (input.value !== '' && input.validity.valid) settings.custom[key] = input.valueAsNumber;
      save();
      renderSettings();
    };
    row.append(element('span', name), input);
    get('custom-levels').append(row);
    customInputs.set(key, input);
  }
  for (const [key, label] of Object.entries(scenarios)) {
    get('events').append(makeButton(label, () => {
      setSandbox(false);
      if (model?.trigger(key)) refresh();
    }));
  }

  function renderSettings() {
    for (const [key, button] of levelButtons) press(button, key === settings.difficulty);
    for (const [minutes, button] of durationButtons) press(button, minutes === settings.minutes);
    for (const [index, button] of nightButtons.entries()) {
      button.disabled = index > cleared;
      button.dataset.complete = String(index < cleared);
      press(button, selectedNight === index + 1);
    }
    const custom = selectedNight === customNight;
    customButton.disabled = cleared < nights.length;
    customButton.dataset.complete = String(customCleared);
    press(customButton, custom);
    hide('threat', custom);
    hide('custom', !custom);
    hide('dispatch-setting', selectedNight > calls.length);
    hide('seed-row', !debug);
    for (const [key, input] of customInputs) input.value = settings.custom[key];
    hide('continue', !savedNight);
    put('home-progress', savedNight ? nightLabel(savedNight) : '');
    hide('enable-audio', !settings.audio || audio.ready());
    for (const [id, key] of Object.entries({ 'audio-setting': 'audio', 'menu-music': 'menuMusic', intro: 'intro', tree: 'tree', reduced: 'reduced', captions: 'captions' })) {
      get(id).checked = settings[key];
    }
    press(get('sound'), settings.audio);
    get('sound').ariaLabel = settings.audio ? 'Mute park audio' : 'Enable park audio';
    get('volume').value = settings.volume;
    get('tree-brightness').value = settings.treeBrightness;
    get('seed').value = settings.seed;
    put('hour', 'Each in-game hour lasts ' + settings.minutes * 10 + ' seconds.');
    put('brief-details', [nightLabel(selectedNight), custom ? null : difficulties[settings.difficulty].label, settings.minutes + ' minutes']
      .filter(Boolean).join(' · '));
    dialog.dataset.reduced = String(reduced());
    stage.dataset.reduced = String(reduced());
  }

  function lights() {
    let key = 'menu', power = 100, camera = false, west = false, east = false, westClosed = false, eastClosed = false, side = '', species = '';
    const now = performance.now();
    let phaseAt = now;
    if (screen === 'shift' && current) {
      key = current.phase;
      phaseAt -= current.phaseAge * 1000;
      if (key === 'normal' && current.script === 'holiday') key = 'holiday';
      if (current.outage?.stage === 'eyes' && !paused && !sandbox) {
        species = current.outage.species;
        side = current.outage.side;
      }
      if (key === 'rescue' && !free) key = 'sunrise';
      power = Math.ceil(current.power / 5) * 5;
      if (!paused && !sandbox) {
        camera = current.monitor && ['normal', 'survival'].includes(key);
        west = current.exits.west.light;
        east = current.exits.east.light;
        westClosed = current.shutterMotion.west.position === 1;
        eastClosed = current.shutterMotion.east.position === 1;
      }
      if (key === 'attack') {
        species = current.cause === 'signal' ? '' : current.cause;
        side = current.attackSide || '';
        phaseAt += attackBeat.impact * 1000;
        if (!current.attackSignal) key = 'blackout';
      }
      if ((paused || sandbox) && ['rescue', 'attack'].includes(key)) key = 'blackout';
    } else if (screen === 'debrief') {
      key = result?.type === 'won' ? 'sunrise' : 'blackout';
    }
    const effect = !paused && !sandbox && overlay && overlay.until > now ? overlay : null;
    const accent = ['impact', 'reveal'].includes(effect?.type) ? effect.type : '';
    const payload = { command: 'night', key, power, monitor: camera, west, east, westClosed, eastClosed, reduced: reduced(),
      brightness: settings.treeBrightness, serial, accent, overlay: accent ? 'footstep' : effect?.type || '',
      intensity: effect?.strength || 0, side: side || effect?.side || '', species: species || effect?.species || '' };
    if (screen === 'shift' && current && !paused && !sandbox) {
      payload.danger = Math.round(current.danger * 8) / 8;
      payload.presence = current.outage?.stage === 'eyes';
    }
    if (effect?.type === 'charge') payload.chargeDuration = effect.duration;
    const fingerprint = JSON.stringify(payload);
    if (fingerprint !== lastTree) {
      lastTree = fingerprint;
      logOutput('tree', payload);
      tree.update({ ...payload, phaseAt, effectAt: effect?.start ?? now });
    }
  }

  function pulse(event, ttl) {
    if (overlay?.until > performance.now() && lightingPriority[overlay.type] > lightingPriority[event.type]) return;
    const now = performance.now();
    overlay = { ...event, start: now, until: now + ttl };
    serial++;
    lights();
  }

  function ambience() {
    if (!dialog.open || paused || sandbox || !settings.audio) return;
    if (screen !== 'shift' || !current) {
      audio.layers(screen === 'home' ? { 'night-menu': .22, rain: .10, ...(settings.menuMusic && { 'night-island-tape': .82 }) } : {});
      return;
    }
    if (['grid', 'blackout', 'attack', 'rescue'].includes(current.phase)) {
      const presence = current.outage?.stage === 'eyes';
      audio.layers(current.phase === 'blackout' && current.outage.stage !== 'silence'
        ? { rain: .045, ...(presence && { 'night-drift': .38 }) } : {}, !presence);
      return;
    }
    const { danger, animals, exits, monitor } = current;
    const inBay = animals.carnotaurus.node === 'maintenance';
    audio.layers({ rain: current.storm ? .27 : .11, jungle: .028, 'night-office-fan': current.monitor ? .11 : .26,
      'night-room-tone': current.monitor ? .025 : .12,
      ...(danger > 0 && { 'night-pulse': danger * (call ? .13 : .26) }),
      ...((exits.west.light || exits.east.light) && { generator: .065 }),
      ...(inBay && { 'night-drift': monitor && current.camera === 'maintenance' ? .33 : .047 }),
      ...(current.echo && { 'night-signal-loss': .22 }),
      ...(monitor && current.dropout && { 'night-signal-loss': .12 }),
      ...(monitor && Object.values(animals).some(a => a.state === 'inside') && { breath: .22 }),
      ...(current.monitor && { static: .024 }) });
  }

  function playCall() {
    if (!call || call.playing || paused || !settings.audio || !audio.ready()) return;
    const transmission = call;
    transmission.playing = true;
    const ticket = ++transmission.ticket;
    const active = () => call === transmission && ticket === transmission.ticket;
    if (transmission.ringing) {
      logOutput('audio', { key: 'ring' });
      transmission.position = audio.signal('ring', transmission.offset, () => {
        if (!active()) return;
        Object.assign(transmission, { ringing: false, playing: false, offset: 0, position: undefined });
        playCall();
      });
      return;
    }
    const key = calls[transmission.night - 1].asset;
    logOutput('audio', { key });
    void audio.cue(key, transmission.night === 4 ? .46 : .64, -.18, {
      channel: 'dispatch', offset: transmission.offset,
      onStart(length, position) { if (active()) transmission.position = position; },
      onEnd() {
        if (!active()) return;
        finishCall();
      },
    }).then(played => { if (!played && active()) finishCall(); });
  }

  function clearCall() {
    call = null;
    hide('hang-up', true);
  }

  function stopCall() {
    clearCall();
    audio.stopChannel('dispatch');
    audio.stopChannel('handset');
  }

  function finishCall() {
    if (!call) return;
    stopCall();
    audio.signal('click');
    logOutput('audio', { key: 'handset-click' });
    refresh();
  }

  function suspendCall() {
    if (!call) return;
    if (call.position) call.offset = call.position();
    call.position = undefined;
    call.playing = false;
    call.ticket++;
    audio.stopChannel('handset');
    audio.stopChannel('dispatch');
  }

  function playEvent(event) {
    const { type, species, side, strength } = event;
    const direction = soundDirection(side);
    const audible = settings.audio && audio.ready();
    const cueAvailable = audible || (settings.captions && Boolean(event.caption));
    const cue = (key, gain, options) => {
      logOutput('audio', { key, gain, side });
      void audio.cue(key, gain, direction, options);
    };
    if (type === 'switch' || type === 'monitor') {
      audio.stopChannel('cctv-feeding');
      cue(type === 'switch' ? 'night-crt-switch' : event.on ? 'night-crt-on' : 'night-crt-off', .48, { channel: 'cctv' });
    }
    if (type === 'call-start') {
      call = { night: event.night, ringing: true, ticket: 0, offset: 0 };
    }
    if (type === 'light' && !paused && !sandbox) cue('relay', .18, { length: .12 });
    if (type === 'shutter' || type === 'lockdown') {
      cue(type === 'lockdown' || event.on ? 'night-shutter-down' : 'night-shutter-up', .72, { channel: 'shutter-' + (side || 'both') });
      pulse({ type: 'shutter', side: side || 'east', strength: event.on || type === 'lockdown' ? .95 : .48 }, 950);
    }
    if (type === 'fault') {
      stopCall();
      audio.layers({}, true);
      audio.stopChannel('cctv');
      cue('shutdown', .61);
      cue('night-crt-off', .43);
    }
    if (type === 'dispatch') cue('relay', .42);
    if (type === 'thunder') {
      cue('thunder', strength || .5);
      if (cueAvailable) pulse(event, 650);
    }
    if (type === 'call') cue(species, strength || .51);
    if (type === 'isolation-gate') cue('gate', .48, { length: 1.4, channel: 'isolation-gate' });
    if (type === 'tracking-jump') cue('frill', reduced() ? .14 : .35, { rate: 1.55, length: .5, channel: 'cctv' });
    if (type === 'dropout') cue('static', .38, { length: .65, channel: 'cctv' });
    if (type === 'stalk') cue('carnotaurus', .53, { rate: .72, channel: 'growl', length: 1.45 });
    if (type === 'echo') cue('frill', .55, { rate: .5, channel: 'echo' });
    if (type === 'monitor' && event.on) audio.stopChannel('echo');
    if (type === 'jam') cue('static', .60, { length: .7 });
    if (type === 'jammed') cue('failed', .25, { length: .3, channel: 'relay-' + side });
    if (type === 'office-breath') cue('breath', .27, { length: .9, channel: 'nearby' });
    if (type === 'approach') {
      cue('footstep', .42, { length: 1.4, rate: side === 'west' ? 1.09 : .84, channel: 'approach-' + side });
      if (species === 'dilophosaurus') cue('dilophosaurus', .35, { length: 1.15 });
    }
    if (type === 'feeding') cue('metal', event.close ? .56 : .095, { length: 1.35, channel: 'cctv-feeding' });
    if (type === 'feeding-end') audio.stopChannel('cctv-feeding');
    if (type === 'tape-bleed') cue('night-signal-loss', .25, { length: .85, channel: 'cctv' });
    if (type === 'reveal') {
      cue('night-hall-shock', reduced() ? .28 : .73, { channel: 'reveal-' + side });
      pulse({ ...event, strength: .54 }, 290);
    }
    if (type === 'charge') {
      cue('night-rex-run', .96, { channel: 'charge', rate: 5.05 / event.duration });
      if (cueAvailable) pulse({ type: 'charge', strength: .82, side, species, duration: event.duration }, event.duration * 1000);
    }
    if (type === 'strike') {
      if (species === 'rex') {
        audio.stopChannel('charge');
        cue('night-field-impact', .58, { rate: .72 });
        cue('metal', .46, { length: 1.3, rate: .81 });
      }
      cue('night-field-hit', .47, { channel: 'hit-' + side });
      if (cueAvailable) pulse({ ...event, type: 'impact', strength: .72 }, 650);
    }
    if (type === 'retreat') cue('footstep', .31, { length: 1.25, rate: species === 'rex' ? .65 : 1.15 });
    if (type === 'footstep') {
      cue('footstep', strength);
      if (cueAvailable) pulse(event, 1450);
    }
    if (type === 'recede') cue('footstep', .38, { length: 2.8 });
    if (type === 'dead-power') {
      stopCall();
      audio.stop();
      overlay = null;
      if (event.impact) cue('night-field-hit', .47, { channel: 'hit-' + side });
      cue('night-brownout', .85, { channel: 'breaker' });
    }
    if (type === 'outage-presence') {
      setPan(side === 'west' ? .025 : .975);
      cue('breath', .66, { channel: 'presence' });
    }
    if (type === 'outage-silence') audio.stop();
    if (type === 'morning') { stopCall(); audio.stop(); cue('night-daybreak', .72, { channel: 'dawn' }); }
    if (type === 'arrival') { stopCall(); audio.stop(); cue('helicopter', .68); }
    if (type === 'strike-start') {
      result = event;
      overlay = null;
      stopCall();
      audio.stop();
    }
    if (type === 'impact') {
      serial++;
      if (species === 'signal') cue('night-death-dilophosaurus', reduced() ? .35 : .77, { channel: 'death-roar', rate: .61 });
      else cue('night-death-' + species, reduced() ? .47 : .95, { channel: 'death-roar' });
      cue('night-field-impact', reduced() ? .13 : .36, { channel: 'scare-impact', length: .32 });
    }
    if (type === 'signal-lost') {
      cue('night-signal-loss', .26, { channel: 'cctv' });
    }
    if (type === 'opening') cue('theme', .82, { music: true });
    if (type === 'holiday') cue('bells', .46);
    if (type === 'won' || type === 'lost') finish(event);
  }

  function finish(event) {
    result = event;
    if (free) {
      model.trigger('calm');
      setSandbox(true);
      return;
    }
    dialog.dataset.result = event.type;
    const won = event.type === 'won';
    const final = won && event.night === nights.length;
    if (won && event.night === customNight) {
      customCleared = true;
      setStored('jurassic-night-custom-cleared', 'true');
    } else if (won) {
      cleared = Math.max(cleared, event.night);
      setStored('jurassic-night-cleared', cleared);
      savedNight = Math.min(nights.length, event.night + 1);
      setStored('jurassic-night-continue', savedNight);
    }
    selectedNight = event.night;
    const total = Math.floor(current.elapsed / current.duration * 360);
    const endTime = (Math.floor(total / 60) || 12) + ':' + String(total % 60).padStart(2, '0') + ' AM';
    const reserve = Math.ceil(current.power) + '% reserve';
    put('report', won ? nightLabel(event.night) + '   /   ' + reserve + '   /   ' + settings.minutes + ' min'
      : event.species === 'signal' ? endTime + '   /   Signal source unknown'
      : endTime + '   /   ' + nightSpecies[event.species] + '   /   ' + current.attackSide + ' entrance');
    put('incident', won ? '' : current.power === 0 ? 'The shutters opened when the reserve ran dry.'
      : { signal: 'The recovered tape shows two operators at the desk.', rex: 'The last frame on the west road shows an open gate.',
        raptor: 'Claw marks run down the inside of the west shutter.',
        dilophosaurus: 'The east window is coated in venom. The latch is intact.',
        carnotaurus: 'The microphone caught a breath. Then the click of a relay.' }[event.species]);
    put('result-code', won ? (final ? 'INGEN / SHIFT CLOSED' : '06:00 / SOUTH OUTPOST') : 'SOUTH OUTPOST / ' + nightLabel(event.night));
    put('result', won ? (final ? 'Assignment complete' : event.night === 5 ? 'Week complete' : 'Shift complete') : 'Operator missing');
    hide('incident', won);
    hide('pay', !won || event.night !== 5);
    hide('credits', !final);
    hide('next-night', !won || event.night === customNight);
    put('next-night', final ? 'Configure Custom Night' : event.night === 5 ? 'Start overtime' : 'Continue');
    put('retry', won ? 'Replay night' : 'Retry night');
    show('debrief', won ? 'dawn' : 'death-roar');
    if (final) void audio.cue('welcome', .75, 0, { music: true });
  }

  function setPan(value, immediate = false) {
    panTarget = clamp(value);
    if (immediate || reduced()) pan = panTarget;
    positionOffice();
  }

  function positionOffice() {
    const distance = Math.max(0, panorama.offsetWidth - office.clientWidth);
    const origin = pan * distance;
    panorama.style.transform = 'translateX(' + (-origin).toFixed(1) + 'px)';
    for (const panel of wallPanels) {
      const visible = panel.offsetLeft >= origin - 4 && panel.offsetLeft + panel.offsetWidth <= origin + office.clientWidth + 4;
      panel.inert = !visible;
    }
  }

  function render() {
    const state = current;
    if (screen !== 'shift' || !state) return;
    const usable = ['normal', 'survival'].includes(state.phase) && !state.ended;
    stage.dataset.echo = String(state.echo);
    const minutes = Math.floor(state.elapsed / state.duration * 360);
    const hour = Math.floor(minutes / 60);
    stage.dataset.phase = state.phase;
    stage.dataset.attackSignal = String(state.attackSignal);
    stage.dataset.outage = state.outage?.stage || '';
    hide('event-menu', !free);
    stage.dataset.low = String(state.power < 16 && usable);
    hide('pause', state.ended);
    put('hud-label', free ? 'FREE PLAY' : nightLabel(state.night).toUpperCase());
    put('clock', (hour || 12) + ' AM');
    put('power-label', 'RESERVE');
    put('power', free ? 'UNLIMITED' : Math.ceil(state.power) + '%');
    const loads = usable ? 1 + Number(state.monitor)
      + Object.keys(state.exits).reduce((sum, side) => sum + Number(state.exits[side].light) + Number(state.shutterMotion[side].draw), 0) : 0;
    usage.forEach((bar, index) => bar.classList.toggle('on', index < loads));
    get('usage').ariaLabel = 'Power usage ' + loads + ' of ' + usage.length;
    put('caption', settings.captions ? state.caption : '');

    hide('hang-up', !call || !settings.audio);
    const callStatus = call && settings.audio ? call.ringing ? 'Incoming call' : call.night === 1 ? 'Orientation call' : 'Dispatch call' : '';
    put('call-status', callStatus);
    hide('call-status', !callStatus);
    hide('stage-message', state.phase !== 'grid');
    hide('monitor-toggle', !usable);
    hide('look', (!usable && state.phase !== 'blackout') || state.monitor || state.monitorMoving);
    stage.dataset.monitorMoving = String(state.monitorMoving);
    const handle = get('monitor-toggle');
    handle.setAttribute('aria-disabled', String(state.monitorMoving));
    const blocked = state.monitorMoving || paused || sandbox;
    monitor.inert = !state.monitor || blocked;
    office.inert = state.monitor || blocked;
    if (displayedMonitor !== state.monitor) {
      displayedMonitor = state.monitor;
      stage.dataset.monitor = String(state.monitor);
      monitor.setAttribute('aria-hidden', String(!state.monitor));
      handle.setAttribute('aria-expanded', String(state.monitor));
      put('monitor-word', state.monitor ? 'Lower monitor' : 'Raise monitor');
    }
    for (const opening of openings) {
      const side = opening.dataset.entrance;
      const { light, shutter } = state.exits[side];
      opening.dataset.light = String(light);
      opening.dataset.shutter = String(shutter);
      opening.style.setProperty('--shutter-motion', state.shutterMotion[side].duration + 's');
      const animal = opening.querySelector('.jg-door-animal');
      const danger = state.thresholds[side];
      const present = Boolean(danger);
      opening.dataset.shock = String(Boolean(present && light && state.time - danger.revealedAt < .31));
      animal.hidden = !present || state.shutterMotion[side].position === 1;
      opening.dataset.arriving = String(Boolean(present && state.time < (danger.charge ? danger.until - .95 : danger.arrived + .3)));
      if (present && animal.dataset.species !== danger.species) {
        animal.dataset.species = danger.species;
        animal.src = thresholdArt(danger.species);
      }
      const outageAnimal = opening.querySelector('.jg-outage-animal');
      const glint = opening.querySelector('.jg-outage-glint');
      const outage = state.outage;
      const reveal = outage?.stage === 'eyes' && outage.side === side;
      outageAnimal.hidden = !reveal;
      glint.toggleAttribute('hidden', !reveal);
      if (reveal && outageAnimal.dataset.species !== outage.species) {
        outageAnimal.dataset.species = outage.species;
        outageAnimal.src = thresholdArt(outage.species);
        const [x, y] = thresholdEyes[outage.species];
        for (const circle of glint.children) {
          circle.setAttribute('cx', x);
          circle.setAttribute('cy', y);
        }
      }
    }
    for (const window of watchWindows) {
      const side = window.dataset.window;
      const light = state.exits[side].light;
      const danger = state.thresholds[side];
      const present = Boolean(danger);
      window.dataset.light = String(light);
      const reflection = window.querySelector('img');
      reflection.hidden = !light || !present || state.shutterMotion[side].position < .7;
      if (present && reflection.dataset.species !== danger.species) {
        reflection.dataset.species = danger.species;
        reflection.src = thresholdArt(danger.species);
      }
    }
    for (const panel of wallPanels) panel.dataset.jammed = String(state.doors[panel.dataset.panel]?.breachAt !== undefined);
    for (const button of lightButtons) {
      button.disabled = !usable;
      press(button, state.exits[button.dataset.light].light);
    }
    for (const button of shutterButtons) {
      button.disabled = !usable;
      press(button, state.exits[button.dataset.shutter].shutter);
    }
    if (state.monitor) {
      const camera = cameras.find(item => item.id === state.camera);
      put('camera-id', 'CAM ' + camera.number);
      put('camera-name', camera.name);
      if (get('feed').dataset.channel !== camera.id) {
        get('feed').dataset.channel = camera.id;
        get('crosshair').setAttribute('transform', 'translate(' + camera.x + ' ' + camera.y + ')');
        for (const route of get('roads').children) {
          route.classList.toggle('jg-tuned', Boolean(route.dataset.ends?.split(' ').includes(camera.id)));
        }
      }
      const sweep = cameraSweep(camera, state.time, reduced() || state.tapeBleed
        || (state.chargeProgress !== null && ['tour', 'west'].includes(camera.id)));
      hide('bearing', !sweep.trim);
      get('bearing').style.setProperty('--bearing', (sweep.position * 100).toFixed(1) + '%');
      get('camera').ariaLabel = 'Live camera feed · ' + camera.name;
      put('signal', state.tapeBleed ? 'FOREIGN SIGNAL' : state.interference ? 'ACQUIRING' : camera.audioOnly ? 'AUDIO ONLY'
        : state.block ? 'OBSTRUCTED' : 'TRACKING');
      put('tape-time', tapeTime(state.time) + ' SP');
      hide('no-video', !camera.audioOnly || state.interference);
      for (const [key, buttons] of cameraButtons) {
        for (const button of buttons) press(button, key === state.camera);
      }
    }
    if (displayedPhase !== state.phase) {
      displayedPhase = state.phase;
      hide('cinematic', !['attack', 'rescue'].includes(state.phase));
      hide('impact', state.phase !== 'attack');
      hide('impact-head', state.phase !== 'attack');
      const dawn = state.phase === 'rescue' && !free;
      stage.dataset.dawn = String(dawn);
      hide('dawn-clock', !dawn);
      if (state.cause && state.phase === 'attack') {
        const impact = get('impact');
        impact.dataset.species = state.cause;
        stage.dataset.attacker = state.cause;
        stage.dataset.attackSide = state.attackSide || '';
        const echo = state.cause === 'signal';
        impact.src = echo ? nightArt('recovered-transmission') : strikeArt(state.cause);
        get('impact-head').src = nightArt('head-' + (echo ? 'carnotaurus' : state.cause));
      }
    }
  }

  function refresh(now = performance.now() / 1000, force = true) {
    if (!model) return;
    current = model.snapshot();
    const events = model.drainEvents();
    for (const event of events) playEvent(event);
    if (!current || screen !== 'shift') return;
    playCall();
    const displayTick = Math.floor(current.time * 30);
    if (force || events.length || renderedTime !== displayTick) {
      renderedTime = displayTick;
      render();
      lights();
      ambience();
      if (debug && get('diagnostics').open) put('log', JSON.stringify({ ...model.diagnostics(), outputs: outputLog }, null, 2));
    }
    if (!paused && !sandbox && current.monitor) {
      cameraRenderer ||= nightCamera(get('camera'));
      cameraRenderer.draw(current, cameras.find(camera => camera.id === current.camera), now, reduced());
    }
  }

  function tick(now) {
    if (!model || !dialog.open) return;
    if (!paused && !sandbox) {
      const dt = last ? (now - last) / 1000 : 0;
      model.advance(dt);
      if (Math.abs(pan - panTarget) > .001) {
        pan += (panTarget - pan) * (1 - Math.exp(-Math.min(.09, dt) * 15));
        positionOffice();
      }
      refresh(now / 1000, false);
    }
    last = now;
    if (model) animation = requestAnimationFrame(tick);
  }

  function interact(type, key, on) {
    if (!model || paused || sandbox || !model.interact(type, key, on)) return false;
    refresh();
    return true;
  }

  function releaseLights() {
    if (model) for (const side of lightKeys.values()) model.interact('light', side, false);
    lightKeys.clear();
  }

  function gameOverlay() {
    hide('pause-panel', !paused);
    hide('sandbox', !sandbox);
    stage.dataset.paused = String(paused || sandbox);
    for (const id of ['monitor-toggle', 'look', 'pause', 'event-menu', 'hang-up']) get(id).inert = paused || sandbox;
    if (paused) put('pause-stats', (free ? 'Free play' : nightLabel(current.night)) + ' / ' +
      get('clock').textContent + ' / ' + get('power').textContent + (free ? '' : ' reserve'));
    const transcript = !free && settings.intro ? calls[selectedNight - 1]?.text : null;
    hide('transcript', !transcript);
    if (transcript) put('call-text', transcript);
    last = 0;
    refresh();
  }

  function pause(on) {
    if (!model || sandbox || paused === on || current?.ended) return;
    paused = on;
    if (on) { releaseLights(); suspendCall(); audio.stop(); }
    else {
      audio.unlock();
      if (current.charge) {
        const { until, arrived } = current.charge;
        const rate = 5.05 / (until - arrived);
        void audio.cue('night-rex-run', .96, soundDirection('west'), {
          channel: 'charge', rate, offset: (current.time - arrived) * rate,
        });
      }
      if (current.outage?.stage === 'eyes') {
        void audio.cue('breath', .66, soundDirection(current.outage.side), { channel: 'presence', offset: current.time - current.outage.start });
      }
    }
    gameOverlay();
    get(on ? 'resume' : 'pause').focus({ preventScroll: true });
  }

  function setSandbox(on) {
    if (!model || !free || paused || sandbox === on) return;
    sandbox = on;
    if (on) { releaseLights(); audio.stop(); }
    else audio.unlock();
    gameOverlay();
    get(on ? 'events-close' : 'event-menu').focus({ preventScroll: true });
  }

  function abandon(keepAudio) {
    cancelAnimationFrame(animation);
    releaseLights();
    model = current = null;
    paused = sandbox = false;
    last = 0;
    activePointer = swipe = handleSwipe = undefined;
    displayedPhase = '';
    displayedMonitor = undefined;
    renderedTime = undefined;
    overlay = null;
    call = null;
    outputLog.length = 0;
    audio.stop(keepAudio);
  }

  function start(observation = false) {
    if (!dialog.open || (!observation && selectedNight > cleared + 1)) return;
    audio.unlock();
    const recording = calls[selectedNight - 1];
    if (settings.audio && settings.intro && !observation && recording) void audio.preload([recording.asset]);
    void audio.preload(audioKeys);
    void preloadNight();
    abandon();
    result = null;
    serial++;
    free = observation;
    if (!free && selectedNight !== customNight) {
      savedNight = selectedNight;
      setStored('jurassic-night-continue', savedNight);
    }
    const seed = settings.seed === '' ? Date.now() : Number(settings.seed);
    model = nightShift({ ...settings, seed, free, night: selectedNight, debug });
    hide('diagnostics', !debug);
    get('diagnostics').open = false;
    show('shift');
    stage.style.setProperty('--stage-height', stage.clientHeight + 'px');
    setPan(.5, true);
    gameOverlay();
    get('monitor-toggle').focus({ preventScroll: true });
    animation = requestAnimationFrame(tick);
  }

  function show(next, keepAudio) {
    const betweenMenus = next !== screen && !['shift', 'debrief'].includes(next) && !['shift', 'debrief'].includes(screen);
    if (next !== 'shift' && screen === 'shift') abandon(keepAudio);
    if (screen === 'debrief' && next !== 'debrief') {
      audio.stopChannel('death-roar');
      audio.stopChannel('dawn');
    }
    if (screen === 'archive' && next !== 'archive') { overlay = null; audio.stop(); }
    screen = next;
    dialog.dataset.screen = next;
    for (const section of dialog.querySelectorAll('[data-jg-screen]')) section.hidden = section.dataset.jgScreen !== next;
    hide('back', next === 'home' || next === 'shift');
    dialog.scrollTop = 0;
    renderSettings();
    lights();
    ambience();
    if (betweenMenus && dialog.open) {
      dialog.classList.remove('jg-menu-cut');
      void dialog.offsetWidth;
      dialog.classList.add('jg-menu-cut');
      clearTimeout(menuStatic);
      menuStatic = setTimeout(() => dialog.classList.remove('jg-menu-cut'), 235);
      void audio.cue('night-crt-switch', .22, 0, { channel: 'cctv' });
    }
    if (next === 'archive') void loadArchive();
  }

  function renderRecords() {
    if (!archive) return;
    const search = get('search').value.trim().toLowerCase();
    const root = get('records');
    root.replaceChildren();
    const groups = [
      ['Carnivores', row => !supplemental.has(row[0]) && row[5] === 'Carnivore'],
      ['Herbivores and omnivores', row => !supplemental.has(row[0]) && row[5] !== 'Carnivore'],
      ['Supplemental archives', row => supplemental.has(row[0])],
    ];
    for (const [name, group] of groups) {
      const records = archive.species.filter(row => group(row) && (row[1] + ' ' + row[2]).toLowerCase().includes(search));
      if (!records.length) continue;
      const section = element('section', '');
      section.className = 'jg-records-group';
      section.append(element('h3', name));
      const list = element('div', '');
      for (const [key, name] of records) {
        const control = makeButton('', () => selectSpecies(key));
        const portrait = new Image();
        portrait.alt = '';
        portrait.loading = 'lazy';
        portrait.src = dossierArt(key);
        control.dataset.species = key;
        press(control, key === selectedRecord);
        control.append(portrait, element('span', name));
        list.append(control);
      }
      section.append(list);
      root.append(section);
    }
    if (!root.childNodes.length) root.append(element('p', 'No matching species.'));
  }

  function selectSpecies(key) {
    const [id, name, scientific, clade, era, diet, habitat, behavior, number, length, height, threat, , , , , notes] =
      archive.species.find(row => row[0] === key);
    selectedRecord = id;
    const camera = cameras.find(item => item.id === ({ raptor: 'pen', dilophosaurus: 'dilo', carnotaurus: 'carno' }[id] || id));
    hide('record', false);
    get('record').closest('section').dataset.selected = 'true';
    const portrait = get('portrait');
    portrait.src = dossierArt(id);
    portrait.alt = name;
    put('record-number', 'SPECIMEN ' + String(number).padStart(3, '0'));
    put('record-name', name);
    put('scientific', scientific);
    put('note', fieldNotes[id] || notes);
    const facts = get('facts');
    facts.replaceChildren();
    for (const [label, value] of Object.entries({ Classification: clade, Period: era, Diet: diet, Size: length + ' m long / ' + height + ' m high',
      'Estimated mass': mass[id], Habitat: habitat, Behavior: behavior, Paddock: camera?.name || 'Research archive', Containment: threat })) {
      const pair = element('div', '');
      pair.append(element('dt', label), element('dd', value));
      facts.append(pair);
    }
    put('credit', 'Field image provenance');
    get('credit').href = parkMedia('night', 'provenance', 'json');
    for (const control of get('records').querySelectorAll('button[data-species]')) press(control, control.dataset.species === id);
  }

  async function loadArchive() {
    if (archive) { renderRecords(); return; }
    put('records', 'Loading records…');
    try {
      archivePromise ||= catalog();
      archive = await archivePromise;
      if (screen !== 'archive') return;
      renderRecords();
      selectSpecies(selectedRecord || 'rex');
    } catch {
      archivePromise = null;
      if (screen === 'archive') put('records', 'Archive unavailable. Open the database again to retry.');
    }
  }

  dialog.querySelectorAll('[data-jg-open]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.jgOpen === 'briefing') selectedNight = savedNight || 1;
    show(button.dataset.jgOpen);
  }));
  for (const button of dialog.querySelectorAll('.jg-home-modes button, .jg-result-actions button')) {
    button.addEventListener('pointerenter', () => { void audio.cue('relay', .12, 0, { length: .085, channel: 'select' }); });
  }
  get('back').onclick = () => show('home');
  get('exit').onclick = () => dialog.close();
  get('new').onclick = () => { selectedNight = 1; void start(false); };
  get('continue').onclick = () => { if (savedNight) { selectedNight = savedNight; void start(false); } };
  get('start').onclick = () => start(false);
  get('free').onclick = () => start(true);
  get('retry').onclick = () => start(false);
  get('next-night').onclick = () => {
    selectedNight = Math.min(selectedNight + 1, customNight);
    if (selectedNight === customNight) show('briefing');
    else void start(false);
  };
  get('retry-pause').onclick = () => start(free);
  bindTap(get('pause'), () => pause(true));
  bindTap(get('resume'), () => pause(false));
  bindTap(get('quit'), () => show('home'));
  bindTap(get('leave'), () => dialog.close());
  bindTap(get('event-menu'), () => setSandbox(true));
  bindTap(get('events-close'), () => setSandbox(false));
  bindTap(get('hang-up'), finishCall);
  get('observe').onclick = () => start(true);
  get('search').oninput = renderRecords;
  get('vocal').onclick = () => {
    if (!selectedRecord) return;
    audio.unlock();
    void audio.cue(selectedRecord, .88);
    pulse({ type: 'observation', species: selectedRecord }, 10000);
  };

  function setAudio(value) {
    if (!value && current) suspendCall();
    settings.audio = value;
    save();
    audio.mute(!value);
    if (value) enableAudio();
    renderSettings();
    ambience();
  }
  get('sound').onclick = () => setAudio(!settings.audio);
  get('audio-setting').onchange = event => setAudio(event.target.checked);
  get('menu-music').onchange = event => { settings.menuMusic = event.target.checked; save(); ambience(); };
  get('enable-audio').onclick = () => enableAudio();
  get('tree').onchange = event => { settings.tree = event.target.checked; save(); tree.enable(settings.tree); };
  get('link').onclick = () => {
    settings.tree = true; save(); renderSettings(); lights(); tree.enable(true); tree.connect(true);
  };
  for (const id of ['intro', 'captions', 'reduced']) {
    get(id).onchange = event => { settings[id] = event.target.checked; save(); renderSettings(); lights(); };
  }
  get('volume').oninput = event => { settings.volume = Number(event.target.value); audio.configure({ master: settings.volume }); save(); };
  get('tree-brightness').oninput = event => { settings.treeBrightness = Number(event.target.value); save(); lights(); };
  get('diagnostics').ontoggle = () => { if (get('diagnostics').open) refresh(); };
  reducedMotion.addEventListener('change', () => { renderSettings(); lights(); });
  get('seed').onchange = event => {
    settings.seed = event.target.value === '' || !event.target.validity.valid ? '' : event.target.value;
    save();
    renderSettings();
  };

  const handle = get('monitor-toggle');
  let hoveredHandle = false;
  handle.onpointerenter = event => {
    if (event.pointerType === 'mouse' && !event.buttons) hoveredHandle = interact('monitor');
  };
  handle.onpointerleave = () => { hoveredHandle = false; };
  handle.onclick = event => {
    if (event.pointerType === 'touch' || event.detail && (suppressHandleClick || hoveredHandle)) {
      suppressHandleClick = false;
      return;
    }
    interact('monitor');
  };
  handle.onpointerdown = event => {
    suppressHandleClick = false;
    handleSwipe = event.clientY;
    handle.setPointerCapture(event.pointerId);
  };
  handle.onpointerup = event => {
    if (handleSwipe === undefined) return;
    const dy = event.clientY - handleSwipe;
    handleSwipe = undefined;
    if (Math.abs(dy) > 22) {
      suppressHandleClick = true;
      if (current?.monitor ? dy > 0 : dy < 0) interact('monitor');
    } else if (event.pointerType === 'touch') {
      suppressHandleClick = true;
      interact('monitor');
    }
  };
  handle.onpointercancel = () => { handleSwipe = undefined; };
  for (const button of lookButtons) bindTap(button, () => setPan(panTarget + Number(button.dataset.look) * .25));
  for (const button of shutterButtons) bindTap(button, () => interact('shutter', button.dataset.shutter));
  for (const button of lightButtons) {
    const side = button.dataset.light;
    bindTap(button, () => interact('light', side, !current?.exits[side].light));
  }
  office.addEventListener('pointerdown', event => {
    if (event.target.closest('button') || paused || sandbox || !event.isPrimary) return;
    activePointer = { id: event.pointerId, x: event.clientX, y: event.clientY, pan: panTarget };
    office.setPointerCapture(event.pointerId);
  });
  office.addEventListener('pointermove', event => {
    if (paused || sandbox || current?.monitor) return;
    if (activePointer?.id === event.pointerId) {
      const distance = event.clientX - activePointer.x;
      if (Math.abs(distance) > 7) setPan(activePointer.pan - distance / Math.max(90, stage.clientWidth * .52), true);
    } else if (event.pointerType === 'mouse' && !event.target.closest('button')) {
      const bounds = office.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width;
      if (x < .16 || x > .84) setPan(x < .16 ? 0 : 1);
    }
  });
  office.addEventListener('pointerup', event => {
    if (activePointer?.id !== event.pointerId) return;
    const bounds = office.getBoundingClientRect();
    const dx = Math.abs(event.clientX - activePointer.x), dy = activePointer.y - event.clientY;
    if (activePointer.y > bounds.bottom - 86 && dy > 38 && dx < 60) interact('monitor');
    else if (event.pointerType === 'touch' && dx < 8 && Math.abs(dy) < 12) {
      const ratio = (event.clientX - bounds.left) / bounds.width;
      if (ratio < .20 || ratio > .80) setPan(panTarget + (ratio < .20 ? -.25 : .25));
    }
    activePointer = undefined;
  });
  office.addEventListener('pointercancel', () => { activePointer = undefined; });
  monitor.addEventListener('pointerdown', event => {
    if (event.target.closest('button') || !event.isPrimary) return;
    swipe = { id: event.pointerId, y: event.clientY };
    monitor.setPointerCapture(event.pointerId);
  });
  monitor.addEventListener('pointerup', event => {
    if (swipe?.id === event.pointerId && event.clientY - swipe.y > 36) interact('monitor');
    swipe = undefined;
  });
  monitor.addEventListener('pointercancel', () => { swipe = undefined; });

  dialog.addEventListener('keydown', event => {
    if (screen !== 'shift' || paused || sandbox || event.repeat) return;
    const key = event.key.toLowerCase();
    if (!current?.monitor && !current?.monitorMoving && (key === 'arrowleft' || key === 'arrowright' || key === 'home')) {
      event.preventDefault();
      setPan(key === 'home' ? .5 : panTarget + (key === 'arrowleft' ? -.25 : .25));
    }
    if (key === 'm' || event.code === 'Space' && !event.target.closest('button')) { event.preventDefault(); interact('monitor'); }
    if (key === 'q' || key === 'e') {
      const side = key === 'q' ? 'west' : 'east';
      if (interact('shutter', side)) setPan(side === 'west' ? 0 : 1);
    }
    if (key === 'a' || key === 'd') {
      const side = key === 'a' ? 'west' : 'east';
      if (interact('light', side, true)) {
        lightKeys.set(key, side);
        setPan(side === 'west' ? 0 : 1);
      }
    }
  });
  dialog.addEventListener('keyup', event => {
    const key = event.key.toLowerCase();
    if (lightKeys.has(key)) interact('light', lightKeys.get(key), false);
    lightKeys.delete(key);
  });
  function enableAudio() {
    if (!settings.audio) return;
    audio.unlock(() => {
      if (!dialog.open) return;
      hide('enable-audio', true);
      ambience();
      if (current) playCall();
    });
    ambience();
  }
  for (const kind of ['pointerup', 'keydown']) dialog.addEventListener(kind, () => {
    if (!audio.ready()) enableAudio();
  }, { capture: true });
  dialog.addEventListener('cancel', event => {
    if (screen !== 'shift') return;
    event.preventDefault();
    if (sandbox) setSandbox(false);
    else pause(!paused);
  });
  dialog.addEventListener('close', () => {
    abandon();
    tree.enable(false);
    exit?.();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dialog.open && screen === 'shift') pause(true);
  });
  window.addEventListener('blur', () => {
    if (model) { releaseLights(); refresh(); }
  });
  new ResizeObserver(() => {
    if (!stage.clientHeight) return;
    stage.style.setProperty('--stage-height', stage.clientHeight + 'px');
    positionOffice();
  }).observe(stage);

  return function open() {
    if (dialog.open) return;
    dialog.showModal();
    show('home');
    audio.configure({ master: settings.volume });
    audio.mute(!settings.audio);
    enableAudio();
    lights();
    tree.enable(settings.tree);
    void preloadNight();
  };
}
