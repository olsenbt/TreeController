import { effects, experiments, effectByScript, warm, off, swatches, palettePath, effectPath, archiveEffect } from './effects.js';
import { initTreePreview, parseColor } from './tree-preview.js';
import { countdownEffect, countdownMonitor, scheduledEffect } from './countdown.js';
import { performanceEffect, showPlayer } from './show-player.js';
import { liveFrames } from './live-frames.js';
import { makeEffectStudio } from './effect-studio.js';
import { bakeStudio } from './studio-patterns.js';
import { makePainter } from './paint.js';
import { adventSeason, adventDate, adventLabel, adventEffects, calendarEffects, countdown } from './advent.js';
import { makePokemonDraw, pokemonSprite } from './pokemon-draw.js';
import { getStored, setStored } from './storage.js';
import { makeSmash } from './smash.js';
import { byLabel } from './smash-fighters.js';
import { makeUltimatrix } from './ultimatrix.js';
import { makeOmnitrix } from './omnitrix.js';
import { makeMarvel } from './marvel.js';
import { makeAdventPicker } from './advent-picker.js';
import { makeGathering } from './gathering.js';
import { gatheringEffect } from './gathering-preview.js';
import { watchJurassicAudio } from './jurassic.js';
import { makeParkGame } from './jurassic-game.js';
import { parkEffect } from './jurassic-world.js';
import { loadMarvel, media as marvelMedia } from './marvel-data.js';

const LOCAL_APP = 'http://10.0.0.145:8000';
const SEATTLE_LINK = 'https://api.bennettolsen.us/seattle';
const localHub = location.origin === LOCAL_APP;
function seattleBase() {
  const saved = getStored('seattle_address');
  return localHub ? LOCAL_APP : saved?.startsWith('https://') ? saved : SEATTLE_LINK;
}
const trees = {
  olympia: { name: 'Olympia', api: 'https://api.bennettolsen.us', pixelCount: 1000 },
  local: { name: 'Seattle', api: seattleBase(), pixelCount: 100 },
};
const treeParameter = new URLSearchParams(location.search).get('tree');
let selectedTree = Object.hasOwn(trees, treeParameter) ? treeParameter : localHub ? 'local' : 'olympia';
let pixelCount = trees[selectedTree].pixelCount;
let layoutKind;
let layoutReady = false;
let activeLayout;
let layoutRetry;
let connectionGeneration = 0;
let role;
const $ = id => document.getElementById(id);
const stage = showPlayer(play);
const newYear = countdownMonitor(async () => (await requestApi('/countdown', treeCredential)).json());
const openUltimatrix = makeUltimatrix($('ultimatrix'), play, () => activeLayout, () => {
  if (!online || !treeCredential || selectedTree !== 'olympia') return null;
  return async (file, signal) => {
    const response = await fetch(controllerUrl('/private_advent/transforms/' + file), {
      headers: { Authorization: 'Bearer ' + treeCredential }, signal, cache: 'no-store',
    });
    if (!response.ok) throw Error('Clip unavailable');
    return response.blob();
  };
});
const openOmnitrix = makeOmnitrix($('omnitrix'), play);
const openMarvel = makeMarvel($('marvel'), { play, clear: clearMarvel, current: () => current });
const openGathering = makeGathering($('gathering'), gatheringConnection, () => {
  focusActivityOpener('gathering');
});
const restoreParkPlayback = () => {
  if (treeCredential && current.script === parkEffect.script) return reconcileParkPlayback();
};
const openJurassic = makeParkGame($('jurassic-game'), jurassicConnection, {
  restore:restoreParkPlayback,
  exit() {
    if (location.hash === '#park') {
      history.replaceState(null, '', '#advent');
      switchPage();
    }
    focusActivityOpener('jurassic');
  },
});
const openParkSpeakers = watchJurassicAudio($('jurassic-speakers'), async (tree, token) => {
  const route = tree === 'local' ? (localHub ? LOCAL_APP : SEATTLE_LINK) : trees.olympia.api;
  const response = await requestApi('/jurassic/audio', undefined, undefined, { token }, 4500, route);
  return response.json();
});
const privatePicker = makeAdventPicker({
  play,
  mediaUrl: (gift, file) => gift === isaacGift ? './assets/isaac/' + encodeURIComponent(file) : undefined,
  fetchMedia: (file, gift) => gift === isaacGift ? fetch('./assets/isaac/' + encodeURIComponent(file))
    : requestApi('/private_advent/' + encodeURIComponent(file), treeCredential),
  leave() {
    if (location.hash !== '#effects') history.pushState(null, '', '#effects');
    switchPage();
    $('effect-list').querySelector('[aria-controls="advent-character-picker"]')?.focus({ preventScroll: true });
  },
});
const smash = makeSmash($('smash'), play, updateTreeViews);
const activities = { smash: smash.open, ultimatrix: openUltimatrix, omnitrix: openOmnitrix, marvel: openMarvel, gathering: openGathering, jurassic: openJurassic,
  isaac: () => privatePicker.open(isaacGift), 'private-advent': () => privatePicker.open(privateGift) };
const maxColors = 5;
const adventByScript = new Map([...adventEffects, gatheringEffect, parkEffect].map(effect => [effect.script, effect]));
const activityEmblems = { smash:'./assets/smash/emblem.svg', ultimatrix:'./assets/ultimatrix/emblem.svg', gathering:'./assets/gathering/jedi.svg', isaac:'./assets/isaac/isaac-face.webp', jurassic:'./assets/jurassic/emblem.svg' };
const effectByKey = new Map([
  ...[...effects, ...experiments].map(effect => [effect.script, effect]),
  ...adventEffects.map(effect => [effect.key, effect]),
]);
const heroTree = initTreePreview($('tree-preview'));
const pages = [...document.querySelectorAll('main > section')];
const nav = [...document.querySelectorAll('.dock a')];

const treeCredentials = new Map();
let treeCredential = savedCredential(selectedTree);
let online = false;
let connectionUnavailable = false;
let supportsNewEffects = null;
let busy = false;
let checking = false;
let currentPage;
let current = warm;
let lastPlayed = warm;
let toastTimer;
let effectFilter = 'all';
let advent = [];
let calendar = [];
let standardCalendar = [];
let privateGift;
let isaacGift;
let countdownMode = 0;
let scheduledDay;
let frameEnabled = false;
let liveFrame;
let inputPreview;
let previewExpires = 0;
let frameTimer;
let frameRequest;
let frameGeneration = 0;
let frameDelay = 0;
let lastStatusCheck = 0;
let queuedInput;
let outgoingInput;
let inputTimer;
const paintEffect = { script: 'paint', name: 'Tree painting', colors: [], detail: 'Hand-painted lights.' };
let devMode = false;
let calendarMode = getStored('advent_mode') || 'schedule';
let dayOverrides = readStored('advent_days', {});
const season = adventSeason(new Date());
const openedKey = 'advent_opened_' + season;
let opened = new Set(readStored(openedKey, []).filter(day => Number.isInteger(day) && day >= 1 && day <= (season === 2026 ? 32 : 25)));

const painter = makePainter({
  snapshot: () => studioTree.getFrame(),
  submit(frame, changes, clear) {
    inputPreview = frame;
    previewExpires = Date.now() + 450;
    current = lastPlayed = paintEffect;
    syncPlayback();
    queueInput('paint', { changes, clear });
  }
});
const studioTree = initTreePreview($('studio-tree'), painter);
const effectTree = initTreePreview($('fx-tree'), { rotate: true, dark: true });
const allViews = [heroTree, studioTree, effectTree, smash.tree];
const effectStudio = makeEffectStudio(effectTree, {
  async play(effect) {
    const result = await play(effect);
    if (result === 'preview') location.hash = 'effects';
  },
  toast, showAction, button, node, icon,
});
for (const view of allViews) view.setPixelCount(pixelCount);

function setTreeSize(count) {
  if (!Number.isInteger(count) || count < 1 || count > 1000 || count === pixelCount) return;
  pixelCount = count;
  layoutReady = false;
  liveFrame = inputPreview = undefined;
  painter.reset();
  for (const view of allViews) view.setPixelCount(count);
}

function readStored(key, fallback) {
  try {
    const value = JSON.parse(getStored(key));
    return value && Array.isArray(value) === Array.isArray(fallback) && typeof value === typeof fallback ? value : fallback;
  } catch {
    return fallback;
  }
}

function loginKey(tree) {
  return 'tree_login_' + tree;
}

function savedCredential(tree) {
  return getStored(loginKey(tree)) || (tree === 'olympia' ? getStored('password') : null);
}

function forgetSavedCredential(tree) {
  setStored(loginKey(tree), null);
  if (tree === 'olympia') setStored('password', null);
}

function node(tag, className, copy) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (copy !== undefined) element.textContent = copy;
  return element;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function button(className, copy) {
  const element = node('button', className, copy);
  element.type = 'button';
  return element;
}

function toast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 4200);
}

function switchPage() {
  const hash = location.hash.slice(1);
  const next = pages.some(page => page.id === hash) ? hash : 'effects';
  if (next === currentPage) return;
  currentPage = next;
  for (const page of pages) page.hidden = page.id !== currentPage;
  $('header-power').hidden = currentPage === 'effects';
  for (const link of nav) {
    if (link.hash === '#' + (['studio', 'effect-studio'].includes(currentPage) ? 'effects' : currentPage)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (currentPage === 'pokemon') loadPokemon();
  if (currentPage === 'colors') initPicker();
  if (currentPage === 'effect-studio') effectStudio.refresh();
  if (currentPage === 'advent') renderAdvent();
  updateTreeViews();
}

function updateTreeViews() {
  const frame = inputPreview || liveFrame;
  for (const view of [heroTree, studioTree]) {
    view.setEffect(current);
    view.setFrame(frame);
  }
  if ($('smash').open) smash.update(current, liveFrame, online && Boolean(liveFrame), trees[selectedTree].name);
  let detail = '';
  if (!layoutReady && (checking || frameEnabled)) detail = ' · loading LED positions';
  else if (!layoutReady && selectedTree === 'local') detail = ' · sign in for LED positions';
  else if (layoutKind === 'estimated') detail = ' · estimated positions';
  $('studio-status').textContent = trees[selectedTree].name + (online && liveFrame ? ' · live · ' : ' · preview · ') +
    pixelCount.toLocaleString() + ' LEDs' + detail;
  $('paint-tool').disabled = checking || (frameEnabled && !layoutReady);
  $('live-colors').disabled = Boolean(treeCredential && !frameEnabled && online);
  $('live-color-hint').textContent = $('live-colors').disabled
    ? 'Live updates need the new Pi software.' : 'Changes apply as you pick.';
  scheduleFrame();
}

function syncPlayback() {
  stage.sync(current, selectedTree === 'olympia', busy || checking);
  newYear.sync(current, Boolean(online && treeCredential), devMode, busy || checking);
  const stopped = current.script === 'stop';
  const needsReconnect = connectionUnavailable || Boolean(treeCredential);
  $('connection').dataset.state = online ? 'online' : checking ? 'connecting' : needsReconnect ? 'offline' : 'preview';
  $('connection-label').textContent = checking ? 'Connecting…' : online ? 'Connected' : needsReconnect ? 'Reconnect' : 'Connect tree';
  $('connection').setAttribute('aria-label', online ? 'Tree connected, check status' : $('connection-label').textContent);
  const mode = busy ? 'Sending' : online ? (stopped ? 'Power' : 'Now playing') : checking ? 'Connecting' : needsReconnect ? 'Offline' : 'Preview';
  $('hero-mode').textContent = trees[selectedTree].name + ' · ' + mode;
  $('current-effect').textContent = current.name;
  $('current-detail').textContent = current.detail || (current.palette ? 'A repeating color palette.' : 'Selected light effect.');
  $('power-label').textContent = stopped ? 'Turn on' : 'Turn off';
  $('power').disabled = busy || checking;
  $('header-power').disabled = $('power').disabled;
  $('header-power').dataset.on = !stopped;
  $('header-power').setAttribute('aria-label', stopped ? 'Turn tree on' : 'Turn tree off');
  $('sign-out').hidden = !treeCredential;
  $('sign-out').disabled = busy || checking;
  $('tree-select').disabled = busy || checking;
  $('hero').dataset.off = stopped;
  effectStudio.sync({ connected: Boolean(treeCredential), busy: busy || checking,
    tree: trees[selectedTree].name, count: pixelCount });
  syncSelection();
  updateTreeViews();
}

function syncSelection() {
  const encore = current.script === 'studio' && calendar.map(day => day.bonus || day).find(day => day.recipe && day.name === current.name);
  const currentKey = encore?.key || current.key || current.script;
  for (const card of document.querySelectorAll('[data-effect-key]')) {
    const key = card.dataset.effectKey;
    const selected = key === currentKey || (!current.key && current.script !== 'studio' && key.startsWith('calendar-') && card.dataset.effect === current.script);
    card.setAttribute('aria-pressed', String(selected));
    card.disabled = busy || checking;
    const indicator = card.querySelector('.effect-indicator');
    if (indicator) indicator.replaceChildren(icon(selected ? 'check' : 'play'));
  }
  $('apply-colors').disabled = busy || checking || !selectedColors.length;
}

function makeCard(effect) {
  const control = button('effect-card');
  control.dataset.effect = effect.script;
  control.dataset.effectKey = effect.key || effect.script;
  const [first, second = first] = swatches(effect);
  if (effect.key?.startsWith('advent-')) {
    control.append(node('span', 'archive-day', String(effect.day).padStart(2, '0')));
  } else {
    const swatch = node('span', 'effect-swatch');
    swatch.style.setProperty('--swatch', '#' + first);
    swatch.style.setProperty('--swatch2', '#' + second);
    control.append(swatch);
  }
  control.append(node('span', 'effect-name', effect.name), node('span', 'effect-indicator'));
  control.addEventListener('click', () => chooseEffect(effect));
  return control;
}

function makeActivityCard(effect) {
  const marvel = effect.activity === 'marvel';
  const hiddenGift = effect.activity === 'private-advent';
  const isaac = effect.activity === 'isaac';
  const themed = activityEmblems[effect.activity];
  const control = button('effect-card ' + (marvel ? 'shield-card' : themed ? effect.activity + '-card' : hiddenGift ? '' : 'omnitrix-card'));
  const emblem = marvel || themed ? node('img', 'activity-emblem') : hiddenGift ? icon('gift') : node('span', 'omnitrix-card-dial');
  if (marvel) {
    emblem.src = marvelMedia('shield');
    emblem.alt = '';
  } else if (themed) {
    emblem.src = themed;
    emblem.alt = '';
  } else emblem.setAttribute('aria-hidden', 'true');
  if (effect.activity === 'ultimatrix') control.classList.add('ultimate-card');
  control.append(emblem, node('span', 'effect-name', effect.name));
  control.setAttribute('aria-haspopup', 'dialog');
  control.setAttribute('aria-controls', isaac || hiddenGift ? 'advent-character-picker' : activityDialog(effect.activity));
  control.addEventListener('click', activities[effect.activity]);
  return control;
}

function renderEffects() {
  const archive = effectFilter === 'archive';
  const unlocked = calendar.filter(effect => dayState(effect.day) === 'opened');
  if (privateGiftReplacesDay() && dayState(privateGift.day) === 'opened') unlocked.push(standardCalendar[privateGift.day - 1]);
  for (const day of calendar) if (day.bonus && dayState(day.day) === 'opened') unlocked.push(day.bonus);
  const unlockedScripts = new Set(unlocked.map(effect => effect.script));
  const list = archive ? advent : [
    ...(selectedTree === 'olympia' ? [countdownEffect] : []),
    ...unlocked,
    ...effects.filter(effect => !unlockedScripts.has(effect.script)),
  ].filter(effect => effectFilter === 'all' || (effect.kind || (effect.palette && 'palette')) === effectFilter);
  $('effect-list').replaceChildren(...list.map(effect =>
    effect.activity ? makeActivityCard(effect) : makeCard(effect)));
  $('advent-error').hidden = !archive;
  $('experiments').hidden = !devMode || archive;
  $('experiment-list').replaceChildren(...(devMode ? experiments.map(makeCard) : []));
  syncSelection();
}

const activityDialog = activity => activity === 'jurassic' ? 'jurassic-game' : activity;

function focusActivityOpener(activity) {
  const opener = currentPage === 'advent' ? $('calendar').querySelector(`[data-activity="${activity}"]`)
    : $('effect-list').querySelector(`[aria-controls="${activityDialog(activity)}"]`);
  opener?.focus({ preventScroll: true });
}

function updateFilter(buttons, active) {
  for (const control of buttons) control.setAttribute('aria-pressed', String(control === active));
}

function seattleLanRequest(origin) {
  return origin === LOCAL_APP && !localHub;
}

function controllerUrl(path, base = trees[selectedTree].api) {
  return new URL(base + path);
}

async function requestApi(path, credential, effectKey, payload, timeout = 10000, base) {
  const url = controllerUrl(path, base);
  if (effectKey) url.searchParams.set('effect', effectKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const options = { cache: 'no-store', signal: controller.signal, headers: {} };
    if (seattleLanRequest(url.origin)) options.targetAddressSpace = 'local';
    if (credential) options.headers.Authorization = 'Bearer ' + credential;
    if (payload) {
      options.method = 'POST';
      const binary = payload instanceof Uint8Array;
      options.headers['Content-Type'] = binary ? 'application/octet-stream' : 'application/json';
      options.body = binary ? payload : JSON.stringify(payload);
    }
    const response = await fetch(url, options);
    if (!response.ok) {
      let message = 'Tree request rejected';
      if (path === '/jurassic' && [400,409].includes(response.status)) {
        const details = new DOMParser().parseFromString(await response.text(),'text/html').querySelector('p')?.textContent;
        if (details && details.length <= 170) message = details;
      }
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

async function api(path, credential, effectKey) {
  return (await requestApi(path, credential, effectKey)).text();
}

function gatheringConnection(previewOnly = false) {
  return experienceConnection(gatheringEffect,'/gathering',previewOnly);
}

function jurassicConnection(previewOnly = false) {
  return experienceConnection(parkEffect,'/jurassic',previewOnly);
}

function experienceConnection(effect, path, previewOnly) {
  if (previewOnly) return { count: pixelCount, layout: activeLayout };
  if (!treeCredential) return null;
  const credential = treeCredential;
  const selection = selectedTree;
  const generation = connectionGeneration;
  const valid = () => selection === selectedTree && credential === treeCredential && generation === connectionGeneration;
  return {
    id: selection,
    name: trees[selection].name,
    count: pixelCount,
    layout: activeLayout,
    async command(payload) {
      if (payload.command === 'join') await drainInput();
      if (!valid()) throw Error('Tree selection changed');
      const response = await requestApi(path, credential, undefined, payload, 5200);
      return response.json();
    },
    async frame() {
      if (!valid()) throw Error('Tree selection changed');
      const response = await requestApi('/frame', credential, undefined, undefined, 2000);
      if (response.status === 200) return new Uint8Array(await response.arrayBuffer());
    },
    async collection(vault, items) {
      if (!valid()) throw Error('Tree selection changed');
      const url = '/gathering/collection?' + new URLSearchParams({ vault });
      const response = await requestApi(url, credential, undefined, items ? { items } : undefined, 5500);
      return response.json();
    },
    playing() {
      if (!valid()) return;
      online = true;
      connectionUnavailable = false;
      supportsNewEffects = true;
      frameGeneration++;
      liveFrame = inputPreview = undefined;
      painter.reset();
      current = lastPlayed = effect;
      syncPlayback();
    },
  };
}

async function reconcileParkPlayback() {
  const credential = treeCredential;
  const selection = connectionGeneration;
  try {
    const next = JSON.parse(await api('/status?format=json',credential));
    if (selection === connectionGeneration && credential === treeCredential && current.script === parkEffect.script) {
      const known = next.script === 'studio' ? statusEffect(JSON.stringify(next)) :
        next.script === 'stop' ? off : adventByScript.get(next.script) || effectByScript.get(next.script) || effectByKey.get(next.script);
      if (known) { current=known; liveFrame=undefined; syncPlayback(); }
    }
  } catch {}
}

function needsFrames() {
  return $('smash').open || ['effects', 'studio'].includes(currentPage);
}

function scheduleFrame() {
  if (frameTimer || frameRequest || checking || !frameEnabled || !layoutReady || !online || document.hidden ||
      !needsFrames()) return;
  frameTimer = setTimeout(readLiveFrame, frameDelay);
}

async function readLiveFrame() {
  frameTimer = undefined;
  if (checking || !frameEnabled || !layoutReady || !online || document.hidden || !needsFrames()) return;
  const generation = frameGeneration;
  const credential = treeCredential;
  const started = performance.now();
  frameRequest = requestApi('/frame?window=1', credential);
  try {
    const response = await frameRequest;
    if (generation !== frameGeneration || credential !== treeCredential || checking) return;
    frameDelay = Math.max(0, 100 - (performance.now() - started));
    if (response.status === 204) return;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (generation !== frameGeneration || credential !== treeCredential || checking) return;
    const window = liveFrames(bytes, pixelCount * 3, liveFrame, started, performance.now(), newYear.clockBase());
    if (!window) return;
    liveFrame = window;
    stage.follow(window);
    frameDelay = window.next;
    if (Date.now() >= previewExpires && !queuedInput && !outgoingInput) inputPreview = undefined;
    updateTreeViews();
    if (!busy && !checking && !inputPreview && Date.now() - lastStatusCheck > 2800) {
      lastStatusCheck = Date.now();
      api('/status?format=json', treeCredential).then(result => {
        if (generation !== frameGeneration || busy || checking || inputPreview || queuedInput || outgoingInput) return;
        const next = statusEffect(result);
        if (next.script === current.script && next.target === current.target && next.mode === current.mode &&
            (next.script !== 'studio' || next.name === current.name) && (next.key || next.script) === (current.key || current.script)) return;
        painter.reset();
        if (next.script !== 'stop') lastPlayed = next;
        current = next;
        syncPlayback();
      }).catch(() => {});
    }
  } catch (error) {
    if (generation !== frameGeneration || credential !== treeCredential || checking) return;
    if (error.status === 401) playbackError(error);
    if (error.status === 404) frameEnabled = false;
    liveFrame = undefined;
    frameDelay = 950;
    updateTreeViews();
  } finally {
    frameRequest = undefined;
    scheduleFrame();
  }
}

function queueInput(mode, data) {
  if (!treeCredential || !online || !frameEnabled || busy) return;
  if (liveFrame?.source) {
    frameGeneration++;
    liveFrame = undefined;
    clearTimeout(frameTimer);
    frameTimer = undefined;
    frameDelay = 100;
    scheduleFrame();
  }
  if (mode === 'paint' && queuedInput?.mode === mode) {
    const merged = new Map((data.clear ? [] : queuedInput.data.changes).map(change => [change[0], change]));
    for (const change of data.changes) merged.set(change[0], change);
    queuedInput = { mode, data: { clear: data.clear || queuedInput.data.clear, changes: [...merged.values()] } };
  } else {
    queuedInput = { mode, data };
  }
  scheduleInput();
}

function scheduleInput() {
  if (!inputTimer && !outgoingInput && queuedInput) inputTimer = setTimeout(flushInput, 115);
}

async function flushInput() {
  clearTimeout(inputTimer);
  inputTimer = undefined;
  if (!queuedInput || !online || !treeCredential) {
    queuedInput = undefined;
    return;
  }
  if (outgoingInput) return outgoingInput;
  const { mode, data } = queuedInput;
  queuedInput = undefined;
  outgoingInput = requestApi('/' + mode, treeCredential, mode === 'palette' ? 'custom' : 'paint', data)
    .catch(error => { queuedInput = undefined; playbackError(error); })
    .finally(() => { outgoingInput = undefined; scheduleInput(); });
  return outgoingInput;
}

async function drainInput() {
  while (outgoingInput || queuedInput) await (outgoingInput || flushInput());
}

function statusEffect(text) {
  const script = text.trim();
  if (script === 'stop') return off;
  if (script === 'paint') return paintEffect;
  const builtIn = effectByScript.get(script) || adventByScript.get(script) || effectByKey.get(script);
  if (builtIn) return builtIn;
  if (!script.startsWith('{')) {
    return advent.find(effect => effect.script === script)
      || { script, name: script === 'set_colors' || script === 'set_lights' || script === 'set_gradient' ? 'Custom palette' : 'Tree effect' };
  }
  try {
    const data = JSON.parse(script);
    if (data.state === 'failed') {
      return { ...off, name: 'Effect stopped', detail: 'Choose an effect to try again.' };
    }
    if (data.script === 'stop') return off;
    if (data.script === 'paint') return paintEffect;
    const performance = performanceEffect(data.script);
    if (performance) return performance;
    if (data.script === 'countdown') return scheduledEffect(data);
    if (data.script === 'studio' && byLabel.has(data.label)) return { ...byLabel.get(data.label).effect, key: data.effect };
    if (data.script === 'studio') return { script: 'studio', name: data.label || 'Studio effect',
      key: data.effect, detail: 'Custom loop from Effect Studio.', colors: [] };
    const keyed = effectByKey.get(data.effect);
    // Older installs may still be playing the previous effect assigned to this calendar day.
    if (keyed?.script && (!adventByScript.has(keyed.script) || keyed.script === data.script)) return keyed;
    const known = effectByScript.get(data.script) || adventByScript.get(data.script) || advent.find(effect => effect.script === data.script);
    if (known) return known;
    if (Array.isArray(data.colors) && data.colors.every(color => /^[0-9a-f]{6}$/i.test(color))) {
      return { script: data.script, name: data.label || 'Custom palette', key: data.effect, palette: data.colors, path: palettePath(data.colors) };
    }
  } catch {
    return { script: 'unknown', name: 'Tree effect' };
  }
  return { script: 'unknown', name: 'Tree effect' };
}

function resetPlayback() {
  setPrivateGift();
  connectionGeneration++;
  clearTimeout(layoutRetry);
  clearTimeout(frameTimer);
  frameTimer = undefined;
  online = false;
  connectionUnavailable = false;
  supportsNewEffects = null;
  frameEnabled = false;
  frameGeneration++;
  frameDelay = 0;
  liveFrame = queuedInput = inputPreview = undefined;
  lastStatusCheck = 0;
  layoutKind = undefined;
  activeLayout = undefined;
  if (layoutReady) for (const view of allViews) view.setPixelCount(pixelCount);
  layoutReady = false;
  current = lastPlayed = warm;
  painter.reset();
  setStudioTool('rotate');
}

function signOut() {
  treeCredentials.delete(selectedTree);
  forgetSavedCredential(selectedTree);
  treeCredential = null;
  role = undefined;
  devMode = false;
  resetPlayback();
  renderDev();
  syncPlayback();
}

function selectTree(next) {
  selectedTree = next;
  treeCredential = treeCredentials.get(next) || savedCredential(next);
  role = undefined;
  devMode = false;
  resetPlayback();
  setTreeSize(trees[next].pixelCount);
  const url = new URL(location.href);
  if (next === (localHub ? 'local' : 'olympia')) url.searchParams.delete('tree');
  else url.searchParams.set('tree', next);
  history.replaceState(null, '', url);
  renderDev();
  syncPlayback();
}

async function switchTree(next) {
  if (!Object.hasOwn(trees, next) || next === selectedTree || busy || checking) {
    $('tree-select').value = selectedTree;
    return;
  }
  busy = true;
  syncPlayback();
  await drainInput();
  busy = false;
  selectTree(next);
  if (treeCredential) await connect(treeCredential);
}

function showConnect(message = '') {
  const direct = $('open-seattle');
  direct.hidden = selectedTree !== 'local' || localHub;
  direct.href = LOCAL_APP + '/#effects';
  $('connect-heading').textContent = 'Connect to ' + trees[selectedTree].name;
  $('connect-status').textContent = message;
  if (!$('connect-dialog').open) $('connect-dialog').showModal();
}

function applyLayout(positions) {
  if (!heroTree.setLayout(positions)) return false;
  studioTree.setLayout(positions);
  effectTree.setLayout(positions);
  smash.tree.setLayout(positions);
  activeLayout = positions;
  layoutReady = true;
  frameDelay = 0;
  return true;
}

async function loadTreeLayout(generation) {
  if (generation !== connectionGeneration || !online || !frameEnabled || layoutReady) return;
  try {
    const response = await requestApi('/layout', treeCredential);
    const positions = await response.json();
    if (generation !== connectionGeneration) return;
    if (applyLayout(positions)) {
      updateTreeViews();
      return;
    }
  } catch (error) {
    if (generation !== connectionGeneration) return;
    if (error.status === 401) {
      playbackError(error);
      return;
    }
  }
  layoutRetry = setTimeout(() => loadTreeLayout(generation), 1800);
}

async function verifyTree(tree, credential, remember, generation) {
  const endpoint = '/verify?format=json&connect=1' + (remember ? '&remember=1' : '');
  const configured = seattleBase();
  const bases = tree === 'olympia' ? [trees.olympia.api] : [...new Set([configured, !localHub ? SEATTLE_LINK : configured, LOCAL_APP])];
  for (const [attempt, base] of bases.entries()) {
    if (generation !== connectionGeneration) return null;
    try {
      const response = await requestApi(endpoint, credential, undefined, undefined, seattleLanRequest(base) ? 15000 : 10000, base);
      const verified = await response.json();
      if (generation === connectionGeneration) trees[tree].api = base;
      return verified;
    } catch (error) {
      const transient = error instanceof TypeError || error instanceof SyntaxError || error.name === 'AbortError' || [404, 502, 503, 504].includes(error.status);
      if (!transient || attempt === bases.length - 1) throw error;
      if ($('connect-dialog').open) $('connect-status').textContent = 'Trying Seattle’s local network connection…';
    }
  }
}

async function connect(credential, { form = false, remember } = {}) {
  if (checking || busy) return;
  const tree = selectedTree;
  const wasOnline = online;
  const migrating = tree === 'olympia' && credential === getStored('password');
  const keepSignedIn = remember ?? migrating;
  const generation = ++connectionGeneration;
  clearTimeout(layoutRetry);
  checking = true;
  const submit = $('connect-form').querySelector('button');
  submit.disabled = true;
  if (form) $('connect-status').textContent = 'Connecting to ' + trees[tree].name + '…';
  syncPlayback();
  try {
    const auth = await verifyTree(tree, credential, keepSignedIn, generation);
    if (!auth || generation !== connectionGeneration) return;
    if (auth.role !== 'admin' && auth.role !== 'viewer') throw Error('Unsupported login response');
    const response = auth.playback ? JSON.stringify(auth.playback) : await api('/status?format=json', credential);
    if (generation !== connectionGeneration) return;
    const status = auth.playback || (response.trim().startsWith('{') ? JSON.parse(response) : null);
    supportsNewEffects = typeof status?.script === 'string';
    const hasFrames = (auth.liveFrames ?? status?.liveFrames) === true;
    if (hasFrames && !frameEnabled) {
      inputPreview = undefined;
      painter.reset();
      setStudioTool('rotate');
    }
    frameEnabled = hasFrames;
    const waitingForCalendar = [status?.effect, status?.resume?.effect].some(key =>
      key && !effectByKey.has(key) && /^(advent|calendar)-/.test(key));
    if (!auth.playback || waitingForCalendar) {
      await adventReady;
      if (generation !== connectionGeneration) return;
    }
    if ([status?.script, status?.resume?.script].some(script => script?.startsWith('marvel_'))) {
      await marvelReady;
      if (generation !== connectionGeneration) return;
    }
    role = auth.role;
    setPrivateGift(auth.privateAdvent);
    devMode = role === 'admin' && getStored('tree_dev_mode') !== 'false';
    const session = keepSignedIn && typeof auth.session === 'string' && auth.session.startsWith('tree-session.') ? auth.session : null;
    let saved = false;
    if (session) {
      saved = setStored(loginKey(tree), session);
      if (tree === 'olympia') setStored('password', null);
    } else if (form && !keepSignedIn) {
      forgetSavedCredential(tree);
    }
    treeCredential = session || credential;
    treeCredentials.set(tree, treeCredential);
    setTreeSize(auth.pixelCount);
    layoutKind = auth.layout;
    if (auth.positions) applyLayout(auth.positions);
    current = statusEffect(response);
    if (current.script !== 'stop') {
      lastPlayed = current;
    } else if (status?.resume) {
      lastPlayed = statusEffect(JSON.stringify(status.resume));
    }
    online = true;
    connectionUnavailable = false;
    if (!layoutReady && frameEnabled) loadTreeLayout(generation);
    renderDev();
    $('password').value = '';
    if ($('connect-dialog').open) $('connect-dialog').close();
    if (form) toast(keepSignedIn && !saved ? 'Tree connected for this tab.' : 'Tree connected.');
  } catch (error) {
    if (generation !== connectionGeneration) return;
    online = form && wasOnline;
    if (error.status === 401) {
      if (!form) signOut();
      showConnect(form ? 'Incorrect password. Try again.' : 'Sign-in expired. Enter the tree password.');
    } else {
      connectionUnavailable = !online;
      let message = 'Could not reach Olympia. Try again.';
      if (tree === 'local') {
        if (!localHub) {
          message = 'Seattle’s HTTPS link is unavailable. On Seattle Wi‑Fi, allow local network access if asked, or open Seattle directly.';
        } else {
          message = 'The Seattle controller did not respond. Try connecting again.';
        }
      }
      if (form) showConnect(message);
      else toast(message);
    }
  } finally {
    checking = false;
    submit.disabled = false;
    syncPlayback();
  }
}

function playbackError(error) {
  if (error.status === 401) {
    signOut();
    showConnect('Enter the current tree password.');
  } else if (!error.status) {
    online = false;
    connectionUnavailable = true;
    liveFrame = undefined;
    syncPlayback();
    toast('Could not reach the tree.');
  } else if (error.status === 404 || error.status === 503) {
    toast('This effect needs the updated Pi files.');
  } else if (error.status === 403) {
    toast('Developer sign-in is required for this effect.');
  } else {
    toast('The tree could not start that effect.');
  }
}

async function play(effect) {
  if (busy || checking) return;
  const throughTree = Boolean(treeCredential);
  if (treeCredential) {
    if (effect.requiresUpdatedPi && supportsNewEffects === false) {
      toast('This effect needs the updated Pi files.');
      return;
    }
    busy = true;
    syncPlayback();
    try {
      await drainInput();
      if (!treeCredential) return;
      if (effect.script === 'countdown') {
        const mode = effect.rehearsal || 'live';
        const response = await requestApi('/countdown?mode=' + mode, treeCredential, undefined, {});
        effect = scheduledEffect(await response.json());
      } else if (effect.recipe) {
        if (!layoutReady) {
          toast('Waiting for the LED map. Try again in a moment.');
          return;
        }
        const loop = bakeStudio(effect, effectTree.getModel());
        const response = await requestApi('/studio?' + new URLSearchParams({ label: effect.name }),
          treeCredential, undefined, loop, 25000);
        effect = { ...effect, key: (await response.json()).effect };
      } else {
        await api(effect.path || effectPath(effect), treeCredential, effect.key || effect.script);
      }
      online = true;
      frameGeneration++;
      clearTimeout(frameTimer);
      frameTimer = undefined;
      frameDelay = 0;
      liveFrame = undefined;
    } catch (error) {
      playbackError(error);
      return;
    } finally {
      busy = false;
      syncPlayback();
    }
  }
  if (!throughTree && effect.script === 'countdown') effect = scheduledEffect();
  if (effect.script === 'stop') {
    if (current.script !== 'stop') lastPlayed = current;
  } else {
    lastPlayed = effect;
  }
  if (effect.script !== 'paint') {
    inputPreview = undefined;
    painter.reset();
  }
  current = effect;
  syncPlayback();
  if (currentPage !== 'effects' && !$('smash').open) toast(treeCredential ? 'Playing ' + effect.name + '.' : 'Previewing ' + effect.name + '. Connect to play on the tree.');
  return throughTree ? 'live' : 'preview';
}

async function clearMarvel(effect, scope, unloading = false) {
  const path = '/run_script?' + new URLSearchParams({ script: effect.script, marvel_scope: scope, marvel_clear: '1' });
  const playback = current;
  if (treeCredential) {
    if (unloading) {
      const url = controllerUrl(path);
      const headers = { Authorization: 'Bearer ' + treeCredential };
      const options = { headers, keepalive: true };
      if (seattleLanRequest(url.origin)) options.targetAddressSpace = 'local';
      await fetch(url, options).catch(() => {});
      return;
    }
    try {
      const response = await requestApi(path, treeCredential, effect.script);
      if (response.status === 204) return;
    } catch {
      toast('Could not end the S.H.I.E.L.D. sequence on the tree.');
      return;
    }
  }
  if (current === playback && playback.marvelScope === scope) {
    current = lastPlayed = effect;
    frameGeneration++;
    liveFrame = undefined;
    syncPlayback();
  }
}

function chooseEffect(effect) {
  if (effect.flashing && treeCredential) {
    showAction(effect.name, 'This effect flashes the whole tree.', 'Play effect', () => play(effect));
  } else {
    play(effect);
  }
}

function showAction(title, detail, prompt, action) {
  $('action-title').textContent = title;
  $('action-detail').textContent = detail;
  const confirm = $('action-confirm');
  confirm.textContent = prompt || '';
  confirm.hidden = !prompt;
  confirm.onclick = () => {
    $('action-dialog').close();
    action();
  };
  if (!$('action-dialog').open) $('action-dialog').showModal();
}

function dayState(day) {
  const mode = devMode ? dayOverrides[day] || calendarMode : 'schedule';
  if (mode === 'locked') return 'locked';
  if (opened.has(day)) return 'opened';
  if (mode === 'unlocked') return 'ready';
  const legacyDate = devMode && getStored('advent_override');
  const date = legacyDate ? new Date(legacyDate + (/^\d{4}-\d\d-\d\d$/.test(legacyDate) ? 'T12:00:00' : '')) : new Date();
  const today = Number.isFinite(date.getTime()) ? date : new Date();
  return today >= adventDate(season, day) ? 'ready' : 'locked';
}

function markDayOpened(day) {
  opened.add(day);
  setStored(openedKey, JSON.stringify([...opened]));
  renderAdvent();
  renderEffects();
  $('calendar').querySelector('[data-day="' + day + '"]')?.focus();
}

function calendarGift(effect) {
  if (selectedTree === 'olympia' && season === 2026 && effect.day === 27 && effect.recipe) {
    return { ...performanceEffect('starfall'), day: 27, detail: 'A 2 minute 24 second journey from first light to a sky full of fireworks. Polar Orbit is also unlocked in Effects.' };
  }
  // Keep Midnight Chimes in the unlocked effects list as the second Dec 31 gift.
  if (selectedTree === 'olympia' && season === 2026 && effect.day === 31 && effect.recipe) {
    return { ...countdownEffect, day: 31, detail: 'Arm Pacific midnight and leave Countdown playing. Midnight Chimes is also unlocked in Effects.' };
  }
  return effect;
}

function openCalendarDay(effect) {
  const state = dayState(effect.day);
  if (state === 'locked') {
    const forced = devMode && (dayOverrides[effect.day] || calendarMode) === 'locked';
    showAction(adventLabel(effect.day), forced ? 'This day is locked by developer mode.' : 'Opens ' + adventLabel(effect.day) + '.');
  } else if (effect.activity) {
    if (state !== 'opened') markDayOpened(effect.day);
    activities[effect.activity]();
  } else if (state === 'opened') {
    const gift = calendarGift(effect);
    if (gift.selection) {
      showAction(gift.name, gift.detail, 'Play Starfall', () => {
        location.hash = 'effects';
        play(gift);
      });
    } else if (gift.script === 'countdown') {
      showAction(gift.name, gift.detail, 'Start Countdown', () => {
        location.hash = 'effects';
        play(countdownEffect);
      });
    } else {
      showAction(effect.name, effect.detail || adventLabel(effect.day) + ' effect.', 'Play effect', () => chooseEffect(effect));
    }
  } else {
    showAction(adventLabel(effect.day), 'Open this day to reveal its effect.', 'Open gift', () => {
      markDayOpened(effect.day);
      openCalendarDay(effect);
    });
  }
}

function renderAdvent() {
  $('advent-count').textContent = calendar.filter(effect => dayState(effect.day) === 'opened').length + ' of ' + calendar.length + ' opened';
  $('calendar').replaceChildren(...calendar.map(effect => {
    const state = dayState(effect.day);
    const control = button('calendar-day', effect.day === 32 ? 'Jan 1' : effect.day);
    control.dataset.state = state;
    control.dataset.day = effect.day;
    control.setAttribute('aria-label', adventLabel(effect.day) + ', ' + (state === 'opened' ? calendarGift(effect).name : state));
    if (state !== 'locked' && activityEmblems[effect.activity]) {
      control.dataset.activity = effect.activity;
      const emblem = node('img', 'activity-emblem');
      emblem.alt = '';
      emblem.src = activityEmblems[effect.activity];
      control.append(emblem);
    } else control.append(icon(state === 'locked' ? 'lock' : state === 'opened' ? 'check' : 'gift'));
    control.addEventListener('click', () => openCalendarDay(effect));
    return control;
  }));
  renderCountdown();
}

function nextUnlock(now) {
  for (const day of calendar) {
    const mode = devMode ? dayOverrides[day.day] || calendarMode : 'schedule';
    if (mode !== 'schedule' || dayState(day.day) !== 'locked') continue;
    const date = adventDate(season, day.day);
    if (date > now) return date;
  }
  return null;
}

function renderCountdown() {
  const now = new Date();
  const [label, value] = countdown(countdownMode, now, nextUnlock(now));
  $('countdown-label').textContent = label;
  $('countdown-value').textContent = value;
}

async function loadAdvent() {
  try {
    const [response, isaac] = await Promise.all([fetch('./adventContents.json'), fetch('./assets/isaac/gift.json')
      .then(response => response.ok ? response.json() : null).catch(() => null)]);
    if (!response.ok) throw new Error('Advent unavailable');
    advent = (await response.json()).map(archiveEffect);
    standardCalendar = calendarEffects(advent, effects, season);
    if (isaac?.year === season) {
      isaacGift = isaac;
      standardCalendar[isaac.day - 1] = { day: isaac.day, name: isaac.name, key: 'calendar-' + isaac.day, activity: 'isaac' };
      registerCharacterEffects(isaac);
    }
    for (const effect of [...advent, ...standardCalendar]) effectByKey.set(effect.key, effect);
    refreshCalendar();
    for (const effect of calendar) $('dev-day').append(new Option(adventLabel(effect.day), effect.day));
  } catch {
    $('advent-error').textContent = 'The Advent effects could not load. Reload to try again.';
  }
}

function refreshCalendar() {
  calendar = [...standardCalendar];
  if (privateGiftReplacesDay()) {
    const { day, name } = privateGift;
    calendar[day - 1] = { day, name, key: 'calendar-' + day, activity: 'private-advent' };
  }
  renderAdvent();
  renderEffects();
}

function privateGiftReplacesDay() {
  if (!privateGift || privateGift.day === isaacGift?.day) return false;
  const scheduled = standardCalendar[privateGift.day - 1];
  return scheduled && !['gathering', 'jurassic', 'ultimatrix', 'smash'].includes(scheduled.activity);
}

function setPrivateGift(next) {
  if (privateGift) {
    privatePicker.close();
    for (const entry of privateGift.characters) effectByKey.delete(entry.script);
  }
  privateGift = next?.year === season && next.day !== isaacGift?.day ? next : undefined;
  if (privateGift) registerCharacterEffects(privateGift);
  if (isaacGift) registerCharacterEffects(isaacGift);
  if (standardCalendar.length) refreshCalendar();
}

function registerCharacterEffects(gift) {
  for (const entry of gift.characters) {
    effectByKey.set(entry.script, { script: entry.script, name: entry.effectName, colors: entry.colors, requiresUpdatedPi: true });
  }
}

function renderDev() {
  $('admin-settings').hidden = role !== 'admin';
  $('developer-login').hidden = role === 'admin' || !treeCredential || selectedTree === 'local';
  $('tree-select').value = selectedTree;
  $('seattle-settings').hidden = selectedTree !== 'local' || localHub;
  $('seattle-address').value = getStored('seattle_address') || '';
  $('seattle-address-error').textContent = '';
  $('dev-mode').checked = devMode;
  $('dev-controls').hidden = !devMode;
  $('nye-settings').hidden = selectedTree !== 'olympia';
  newYear.sync(current, Boolean(online && treeCredential), devMode, busy || checking);
  $('calendar-mode').value = calendarMode;
  $('dev-day-state').value = dayOverrides[$('dev-day').value] || 'default';
  renderEffects();
  renderAdvent();
}

function setCalendarAccess(mode, overrides) {
  if (role !== 'admin') return;
  calendarMode = mode;
  dayOverrides = overrides;
  setStored('advent_mode', mode);
  setStored('advent_days', JSON.stringify(overrides));
  setStored('advent_override', null);
  renderDev();
}

let picker;
let selectedColors = ['ffc377'];
let activeColor = 0;
const savedPalette = readStored('tree_palette', []);
if (savedPalette.length && savedPalette.length <= maxColors && savedPalette.every(color => /^[0-9a-f]{6}$/i.test(color))) {
  selectedColors = savedPalette;
}
let editingHex = false;

function showColor() {
  const hex = '#' + (selectedColors[activeColor] || 'ffc377');
  if (!editingHex) $('color-hex').value = hex.toUpperCase();
  $('hex-swatch').style.backgroundColor = hex;
  const brightness = Math.round((picker ? picker.color.hsv.v : 100));
  $('brightness').value = brightness;
  $('brightness-value').textContent = brightness + '%';
}

function renderSlots() {
  const count = Math.min(selectedColors.length + 1, maxColors);
  $('color-slots').replaceChildren(...Array.from({ length: count }, (_, index) => {
    const color = selectedColors[index];
    const slot = button('color-slot');
    slot.setAttribute('aria-pressed', String(activeColor === index));
    slot.setAttribute('aria-label', color ? 'Color ' + (index + 1) + ', #' + color : 'Add color ' + (index + 1));
    if (color) slot.style.setProperty('--swatch', '#' + color);
    else {
      slot.dataset.empty = '';
      slot.append(icon('plus'));
    }
    slot.addEventListener('click', () => {
      activeColor = index;
      if (!color) selectedColors[index] = (selectedColors[index - 1] || 'ffc377');
      $('color-error').textContent = '';
      picker?.color.set('#' + selectedColors[index]);
      renderSlots();
      $('color-slots').children[index].focus();
      showColor();
      if (!color) pickLiveColors();
    });
    return slot;
  }));
  $('apply-colors').disabled = busy || checking || !selectedColors.length;
}

function setColor(hex, rerender = true) {
  const adding = !selectedColors[activeColor];
  selectedColors[activeColor] = hex;
  const slot = $('color-slots').children[activeColor];
  if (rerender || adding) renderSlots();
  else if (slot) {
    slot.style.setProperty('--swatch', '#' + hex);
    slot.setAttribute('aria-label', 'Color ' + (activeColor + 1) + ', #' + hex);
  }
  showColor();
}

function initPicker() {
  if (picker || !window.iro) return;
  const mount = $('color-picker');
  picker = new window.iro.ColorPicker(mount, {
    width: Math.round(mount.clientWidth),
    color: '#' + (selectedColors[activeColor] || 'ffc377'),
    layout: [{ component: window.iro.ui.Wheel }]
  });
  picker.on('input:change', color => {
    setColor(color.hexString.slice(1), false);
    pickLiveColors();
  });
  picker.on('input:end', () => renderSlots());
  new ResizeObserver(() => {
    if (mount.clientWidth) picker.resize(Math.round(mount.clientWidth));
  }).observe(mount);
  showColor();
}

function pickLiveColors(force = false) {
  if (!selectedColors.length || busy || (!force && !$('live-colors').checked)) return;
  if (treeCredential && (!frameEnabled || !online)) return;
  const palette = [...selectedColors];
  const rgb = palette.map(hex => parseColor(hex, .1));
  const simulated = new Uint8Array(pixelCount * 3);
  for (let id = 0; id < pixelCount; id++) simulated.set(rgb[id % rgb.length], id * 3);
  inputPreview = simulated;
  previewExpires = Date.now() + 450;
  painter.reset();
  current = lastPlayed = { script: 'set_colors', key: 'custom', name: 'Custom palette', palette, path: palettePath(palette) };
  updateTreeViews();
  queueInput('palette', { colors: palette });
}

function applyPalette() {
  const hex = $('color-hex').value.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    $('color-error').textContent = 'Enter a six-digit hex color.';
    $('color-hex').focus();
    return;
  }
  setColor(hex.toLowerCase());
  const palette = [...selectedColors];
  setStored('tree_palette', JSON.stringify(palette));
  if (online && frameEnabled) pickLiveColors(true);
  else play({ script: 'set_colors', key: 'custom', name: 'Custom palette', palette, path: palettePath(palette) });
}

let pokemon;
let pokemonLoading = false;
let pokemonLimit = 30;
function playPokemon(entry) {
  const key = 'pokemon-' + entry.id;
  play({ script: 'set_colors', key, name: entry.name, palette: entry.palette,
    path: palettePath(entry.palette) + '&label=' + encodeURIComponent(entry.name) });
}

const openPokemonDraw = makePokemonDraw(playPokemon);

async function loadPokemon() {
  if (pokemon || pokemonLoading) return;
  pokemonLoading = true;
  $('pokemon-status').textContent = 'Loading Pokémon…';
  try {
    const [colorResponse, nameResponse] = await Promise.all([
      fetch('./pokemonColors.json'),
      fetch('https://pokeapi.co/api/v2/pokemon/?limit=1025')
    ]);
    if (!colorResponse.ok || !nameResponse.ok) throw new Error('Pokémon unavailable');
    const [palettes, data] = await Promise.all([colorResponse.json(), nameResponse.json()]);
    pokemon = data.results.map(entry => {
      const id = Number(entry.url.split('/').filter(Boolean).pop());
      const name = entry.name.replace(/-/g, ' ').replace(/\b[a-z]/g, letter => letter.toUpperCase());
      return { id, name, slug: entry.name, palette: palettes[id]?.map(color => color.slice(1)) };
    }).filter(entry => entry.palette?.length);
    $('pokemon-random').disabled = pokemon.length === 0;
    renderPokemon();
  } catch {
    $('pokemon-status').textContent = 'Pokémon could not load. Open this tab again to retry.';
  } finally {
    pokemonLoading = false;
  }
}

function renderPokemon() {
  if (!pokemon) return;
  const query = $('pokemon-search').value.toLowerCase().trim().replace(/^#/, '');
  const matches = pokemon.filter(entry => entry.name.toLowerCase().includes(query) || String(entry.id) === query);
  $('pokemon-status').textContent = matches.length ? '' : 'No Pokémon found.';
  $('pokemon-more').hidden = matches.length <= pokemonLimit;
  $('pokemon-list').replaceChildren(...matches.slice(0, pokemonLimit).map(entry => {
    const key = 'pokemon-' + entry.id;
    const control = button('pokemon-card');
    control.dataset.effectKey = key;
    const image = document.createElement('img');
    image.src = pokemonSprite(entry);
    image.alt = '';
    image.loading = 'lazy';
    const palette = node('span', 'pokemon-palette');
    for (const color of entry.palette) {
      const swatch = node('span');
      swatch.style.setProperty('--swatch', '#' + color);
      palette.append(swatch);
    }
    control.append(image, node('span', 'effect-name', entry.name), palette);
    control.addEventListener('click', () => playPokemon(entry));
    return control;
  }));
  syncSelection();
}

for (const control of document.querySelectorAll('.close-dialog')) {
  control.addEventListener('click', () => control.closest('dialog').close());
}
const filters = [...document.querySelectorAll('[data-filter]')];
for (const control of filters) control.addEventListener('click', () => {
  effectFilter = control.dataset.filter;
  updateFilter(filters, control);
  renderEffects();
});
function setStudioTool(tool) {
  const painting = tool === 'paint';
  studioTree.setTool(tool);
  $('studio-viewport').dataset.tool = tool;
  $('orbit-tool').setAttribute('aria-pressed', String(!painting));
  $('paint-tool').setAttribute('aria-pressed', String(painting));
  $('paint-tools').hidden = !painting;
  $('studio-hint').textContent = painting ? 'Paint this side. Rotate to reach the back.' : 'Drag to rotate · Pinch to zoom';
}

$('orbit-tool').addEventListener('click', () => setStudioTool('rotate'));
$('paint-tool').addEventListener('click', () => {
  if (checking || (treeCredential && frameEnabled && !layoutReady)) return;
  if (treeCredential && !frameEnabled) {
    toast('Painting needs the updated Pi software.');
    return;
  }
  setStudioTool('paint');
});
$('reset-view').addEventListener('click', studioTree.resetView);

$('countdown-next').closest('.countdown-banner').addEventListener('click', () => {
  countdownMode = (countdownMode + 1) % 7;
  renderCountdown();
});
setInterval(() => {
  if (currentPage !== 'advent' || document.hidden) return;
  const today = new Date().toDateString();
  if (today !== scheduledDay) {
    scheduledDay = today;
    renderAdvent();
  } else renderCountdown();
}, 1000);

$('connection').addEventListener('click', () => treeCredential ? connect(treeCredential) : showConnect());
$('connect-form').addEventListener('submit', event => {
  event.preventDefault();
  connect($('password').value.trim(), { form: true, remember: $('remember-sign-in').checked });
});
for (const id of ['power', 'header-power']) {
  $(id).addEventListener('click', () => chooseEffect(current.script === 'stop' ? lastPlayed : off));
}
$('settings-button').addEventListener('click', () => $('settings-dialog').showModal());
$('tree-select').addEventListener('change', event => switchTree(event.target.value));
$('seattle-settings').addEventListener('submit', event => {
  event.preventDefault();
  if (checking || busy || selectedTree !== 'local' || localHub) return;
  const address = $('seattle-address').value.trim();
  let origin = SEATTLE_LINK;
  if (address) {
    try {
      const url = new URL(address);
      if ((url.protocol !== 'https:' && url.origin !== LOCAL_APP) || url.username || url.password
          || url.pathname !== '/' || url.search || url.hash) throw new Error();
      origin = url.origin;
    } catch {
      $('seattle-address-error').textContent = 'Enter the HTTPS origin for your Seattle controller, without a path.';
      return;
    }
  }
  if (origin !== trees.local.api) {
    signOut();
    trees.local.api = origin;
  }
  setStored('seattle_address', origin === SEATTLE_LINK ? null : origin);
  $('seattle-address').value = origin === SEATTLE_LINK ? '' : origin;
  $('seattle-address-error').textContent = 'Seattle address saved.';
});
$('developer-login').addEventListener('click', () => {
  $('settings-dialog').close();
  showConnect('Enter your developer password.');
});
$('sign-out').addEventListener('click', () => {
  signOut();
  $('settings-dialog').close();
  toast('Tree disconnected.');
});
$('dev-mode').addEventListener('change', event => {
  if (role !== 'admin') return;
  devMode = event.target.checked;
  setStored('tree_dev_mode', devMode);
  renderDev();
});
$('nye-test').addEventListener('click', async () => {
  if (!devMode || role !== 'admin' || selectedTree !== 'olympia' || !treeCredential || busy || checking) return;
  $('settings-dialog').close();
  location.hash = 'effects';
  window.scrollTo(0, 0);
  await play({ ...countdownEffect, rehearsal: $('nye-mode').value });
});
$('nye-arm').addEventListener('click', () => play(countdownEffect));
$('calendar-mode').addEventListener('change', event => setCalendarAccess(event.target.value, {}));
$('dev-day').addEventListener('change', event => { $('dev-day-state').value = dayOverrides[event.target.value] || 'default'; });
$('dev-day-state').addEventListener('change', event => {
  const overrides = { ...dayOverrides };
  if (event.target.value === 'default') delete overrides[$('dev-day').value];
  else overrides[$('dev-day').value] = event.target.value;
  setCalendarAccess(calendarMode, overrides);
});
$('reset-advent').addEventListener('click', () => {
  showAction('Reset calendar progress?', 'This clears opened days and restores the December schedule on this device.', 'Reset calendar', () => {
    opened.clear();
    setStored(openedKey, null);
    setCalendarAccess('schedule', {});
    $('reset-advent').focus();
  });
});

$('color-hex').addEventListener('input', event => {
  const hex = event.target.value.trim().replace(/^#/, '');
  $('color-error').textContent = '';
  if (!/^[0-9a-f]{6}$/i.test(hex)) return;
  editingHex = true;
  picker?.color.set('#' + hex);
  setColor(hex.toLowerCase(), false);
  editingHex = false;
  pickLiveColors();
});
$('brightness').addEventListener('input', event => {
  if (!picker) return;
  $('color-error').textContent = '';
  picker.color.set({ v: Number(event.target.value) });
  setColor(picker.color.hexString.slice(1), false);
  pickLiveColors();
});
$('clear-colors').addEventListener('click', () => {
  selectedColors = [];
  activeColor = 0;
  setStored('tree_palette', null);
  $('color-error').textContent = '';
  picker?.color.set('#ffc377');
  renderSlots();
  showColor();
});
$('apply-colors').addEventListener('click', applyPalette);
$('pokemon-search').addEventListener('input', () => {
  pokemonLimit = 30;
  renderPokemon();
});
$('pokemon-random').addEventListener('click', () => openPokemonDraw(pokemon));
$('pokemon-more').addEventListener('click', () => {
  pokemonLimit += 30;
  renderPokemon();
});

function openParkRoute() {
  if (location.hash === '#park') openJurassic();
  else openParkSpeakers();
}
window.addEventListener('hashchange', () => { switchPage(); openParkRoute(); });
openParkRoute();
window.addEventListener('popstate', switchPage);
history.scrollRestoration = 'manual';
for (const link of document.querySelectorAll('a[href^="#"]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    switchPage();
    window.scrollTo(0, 0);
  });
}
window.addEventListener('online', () => { if (treeCredential && !online) connect(treeCredential); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  scheduleFrame();
  renderAdvent();
  if (treeCredential && !online && !document.querySelector('dialog[open]')) connect(treeCredential);
});

renderDev();
renderSlots();
showColor();
switchPage();
syncPlayback();
const adventReady = loadAdvent();
const marvelReady = loadMarvel().then(({ subjects, assembly, snap, restore }) => {
  for (const effect of [...subjects, assembly, snap, restore]) effectByKey.set(effect.script, effect);
}).catch(() => {});
if (treeCredential) connect(treeCredential);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
