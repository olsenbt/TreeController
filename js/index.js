import { effects, experiments, effectByScript, warm, off, swatches, palettePath, effectPath, archiveEffect } from './effects.js';
import { initTreePreview } from './tree-preview.js';

const TREE_API = 'https://api.bennettolsen.us';
const $ = id => document.getElementById(id);
const maxColors = 5;
const effectByKey = new Map([...effects, ...experiments].map(effect => [effect.script, effect]));
const kindLabels = { palette: 'Palette', spatial: 'Spatial', animation: 'Animation' };
const drawTree = initTreePreview($('tree-preview'));
const pages = [...document.querySelectorAll('main > section')];
const nav = [...document.querySelectorAll('.dock a')];

let password = localStorage.getItem('password');
let online = false;
let supportsNewEffects = null;
let busy = false;
let checking = false;
let currentPage;
let current = warm;
let lastPlayed = warm;
let toastTimer;
let effectFilter = 'all';
let adventView = 'archive';
let advent = [];
let devMode = localStorage.getItem('tree_dev_mode') === 'true';
let calendarMode = localStorage.getItem('advent_mode') || 'schedule';
let dayOverrides = readStored('advent_days', {});
let opened = new Set(readStored('advent_opened', []).filter(day => Number.isInteger(day) && day >= 1 && day <= 25));

function readStored(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value && Array.isArray(value) === Array.isArray(fallback) && typeof value === typeof fallback ? value : fallback;
  } catch {
    return fallback;
  }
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
    if (link.hash === '#' + currentPage) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  window.scrollTo(0, 0);
  if (currentPage === 'pokemon') loadPokemon();
  if (currentPage === 'colors') initPicker();
  drawTree(current);
}

function syncPlayback() {
  const stopped = current.script === 'stop';
  $('connection').dataset.state = online ? 'online' : password && !checking ? 'offline' : 'preview';
  $('connection-label').textContent = checking ? 'Connecting…' : online ? 'Connected' : password ? 'Reconnect' : 'Connect tree';
  $('connection').setAttribute('aria-label', online ? 'Tree connected, check status' : $('connection-label').textContent);
  $('hero-mode').textContent = busy ? 'Sending to tree' : online ? (stopped ? 'Tree power' : 'Now playing') : password ? 'Tree offline' : 'Tree preview';
  $('current-effect').textContent = current.name;
  $('current-detail').textContent = current.detail || (current.palette ? 'A repeating color palette.' : 'Selected light effect.');
  $('power-label').textContent = stopped ? 'Turn on' : 'Turn off';
  $('power').disabled = busy || checking;
  $('header-power').disabled = $('power').disabled;
  $('header-power').dataset.on = !stopped;
  $('header-power').setAttribute('aria-label', stopped ? 'Turn tree on' : 'Turn tree off');
  $('sign-out').hidden = !password;
  $('sign-out').disabled = busy || checking;
  $('hero').dataset.off = stopped;
  syncSelection();
  drawTree(current);
}

function syncSelection() {
  for (const card of document.querySelectorAll('[data-effect-key]')) {
    const selected = card.dataset.effectKey === (current.key || current.script);
    card.setAttribute('aria-pressed', String(selected));
    card.disabled = busy || checking;
    const indicator = card.querySelector('.effect-indicator');
    if (indicator) indicator.replaceChildren(icon(selected ? 'check' : 'play'));
  }
  $('apply-colors').disabled = busy || checking || !selectedColors.length;
}

function makeCard(effect, featured = false) {
  const control = button(featured ? 'feature-card' : 'effect-card');
  control.dataset.effect = effect.script;
  control.dataset.effectKey = effect.key || effect.script;
  const [first, second = first] = swatches(effect);
  control.style.setProperty('--c1', '#' + first);
  control.style.setProperty('--c2', '#' + second);

  if (!featured) {
    const chip = node('span', 'effect-chip');
    chip.append(icon(effect.kind === 'palette' ? 'colors' : effect.script === 'map_sweep' ? 'code' : 'effects'));
    control.append(chip);
  }
  const copy = node('span');
  copy.append(node('span', 'effect-name', effect.name), node('span', 'effect-kind', kindLabels[effect.kind]));
  control.append(copy, node('span', 'effect-indicator'));
  control.addEventListener('click', () => chooseEffect(effect));
  return control;
}

function renderEffects() {
  const list = effects.filter(effect => effectFilter === 'all' || effect.kind === effectFilter);
  $('featured').replaceChildren(...list.filter(effect => effect.featured).map(effect => makeCard(effect, true)));
  $('effect-list').replaceChildren(...list.filter(effect => !effect.featured).map(effect => makeCard(effect)));
  $('experiments').hidden = !devMode;
  $('experiment-list').replaceChildren(...(devMode ? experiments.map(effect => makeCard(effect)) : []));
  syncSelection();
}

function updateFilter(buttons, active) {
  for (const control of buttons) control.setAttribute('aria-pressed', String(control === active));
}

async function api(path, credential, effectKey) {
  const url = new URL(path, TREE_API);
  if (credential) url.searchParams.set('password', credential);
  if (effectKey) url.searchParams.set('effect', effectKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) {
      const error = new Error('Tree request rejected');
      error.status = response.status;
      throw error;
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

function statusEffect(text) {
  const script = text.trim();
  if (script === 'stop') return off;
  if (effectByScript.has(script)) return effectByScript.get(script);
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
    if (effectByKey.has(data.effect)) return effectByKey.get(data.effect);
    const known = effectByScript.get(data.script) || advent.find(effect => effect.script === data.script);
    if (known) return known;
    if (Array.isArray(data.colors) && data.colors.every(color => /^[0-9a-f]{6}$/i.test(color))) {
      return { script: data.script, name: data.label || 'Custom palette', key: data.effect, palette: data.colors, path: palettePath(data.colors) };
    }
  } catch {
    return { script: 'unknown', name: 'Tree effect' };
  }
  return { script: 'unknown', name: 'Tree effect' };
}

function signOut() {
  password = null;
  online = false;
  supportsNewEffects = null;
  localStorage.removeItem('password');
  syncPlayback();
}

function showConnect(message = '') {
  $('connect-status').textContent = message;
  if (!$('connect-dialog').open) $('connect-dialog').showModal();
}

async function connect(credential, form = false) {
  if (checking || busy) return;
  checking = true;
  const submit = $('connect-form').querySelector('button');
  submit.disabled = true;
  syncPlayback();
  try {
    await api('/verify', credential);
    password = credential;
    localStorage.setItem('password', credential);
    const response = await api('/status?format=json', credential);
    const status = response.trim().startsWith('{') ? JSON.parse(response) : null;
    supportsNewEffects = typeof status?.script === 'string';
    current = statusEffect(response);
    if (current.script !== 'stop') {
      lastPlayed = current;
    } else if (status?.resume) {
      lastPlayed = statusEffect(JSON.stringify(status.resume));
    }
    online = true;
    $('password').value = '';
    if ($('connect-dialog').open) $('connect-dialog').close();
    if (form) toast('Tree connected.');
  } catch (error) {
    online = false;
    if (error.status === 401) {
      signOut();
      showConnect(form ? 'Incorrect password. Try again.' : 'Enter the current tree password.');
    } else if (form) {
      showConnect('Could not reach the tree. Try again.');
    } else {
      toast('Could not reach the tree.');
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
    toast('Could not reach the tree.');
  } else if (error.status === 404 || error.status === 503) {
    toast('This effect needs the updated Pi files.');
  } else {
    toast('The tree could not start that effect.');
  }
}

async function play(effect) {
  if (busy || checking) return;
  if (password) {
    if (effect.requiresUpdatedPi && supportsNewEffects === false) {
      toast('This effect needs the updated Pi files.');
      return;
    }
    busy = true;
    syncPlayback();
    try {
      await api(effect.path || effectPath(effect), password, effect.key || effect.script);
      online = true;
    } catch (error) {
      playbackError(error);
      return;
    } finally {
      busy = false;
      syncPlayback();
    }
  }
  if (effect.script === 'stop') {
    if (current.script !== 'stop') lastPlayed = current;
  } else {
    lastPlayed = effect;
  }
  current = effect;
  syncPlayback();
  if (currentPage !== 'effects') toast(password ? 'Playing ' + effect.name + '.' : 'Previewing ' + effect.name + '. Connect to play on the tree.');
}

function chooseEffect(effect) {
  if (effect.flashing && password) {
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
  const legacyDate = devMode && localStorage.getItem('advent_override');
  const date = legacyDate ? new Date(legacyDate + (/^\d{4}-\d\d-\d\d$/.test(legacyDate) ? 'T12:00:00' : '')) : new Date();
  const today = Number.isFinite(date.getTime()) ? date : new Date();
  return today.getMonth() === 11 && today.getDate() >= day ? 'ready' : 'locked';
}

function makeAdventRow(effect) {
  const control = button('advent-row');
  control.dataset.effectKey = effect.key;
  control.append(node('span', 'day-number', String(effect.day).padStart(2, '0')),
    node('span', 'effect-name', effect.name), node('span', 'effect-indicator'));
  control.setAttribute('aria-label', 'Day ' + effect.day + ', ' + effect.name);
  control.addEventListener('click', () => chooseEffect(effect));
  return control;
}

function openCalendarDay(effect, control) {
  const state = dayState(effect.day);
  if (state === 'locked') {
    const forced = devMode && (dayOverrides[effect.day] || calendarMode) === 'locked';
    showAction('Day ' + effect.day, forced ? 'This day is locked by developer mode.' : 'Opens December ' + effect.day + '.');
  } else if (state === 'opened') {
    showAction(effect.name, effect.detail || 'Day ' + effect.day + ' of the Advent calendar.', 'Play effect', () => chooseEffect(effect));
  } else {
    showAction('Day ' + effect.day, 'Open this day to reveal its effect.', 'Open gift', () => {
      opened.add(effect.day);
      localStorage.setItem('advent_opened', JSON.stringify([...opened]));
      const day = control.textContent.trim();
      renderAdvent();
      $('calendar').querySelector('[data-day="' + day + '"]')?.focus();
      openCalendarDay(effect, control);
    });
  }
}

function renderAdvent() {
  const archive = adventView === 'archive';
  $('advent-list').hidden = !archive;
  $('calendar').hidden = archive;
  $('advent-count').textContent = archive ? advent.length + ' effects' :
    advent.filter(effect => dayState(effect.day) === 'opened').length + ' of 25 opened';

  if (archive) {
    $('advent-list').replaceChildren(...advent.map(makeAdventRow));
  } else {
    $('calendar').replaceChildren(...advent.map(effect => {
      const state = dayState(effect.day);
      const control = button('calendar-day', effect.day);
      control.dataset.state = state;
      control.dataset.day = effect.day;
      control.setAttribute('aria-label', 'Day ' + effect.day + ', ' + (state === 'opened' ? effect.name : state));
      control.append(icon(state === 'locked' ? 'lock' : state === 'opened' ? 'check' : 'gift'));
      control.addEventListener('click', () => openCalendarDay(effect, control));
      return control;
    }));
  }
  syncSelection();
}

async function loadAdvent() {
  try {
    const response = await fetch('./adventContents.json');
    if (!response.ok) throw new Error('Advent unavailable');
    advent = (await response.json()).map(archiveEffect);
    for (const effect of advent) effectByKey.set(effect.key, effect);
    for (const effect of advent) $('dev-day').append(new Option('Dec ' + effect.day, effect.day));
    renderAdvent();
  } catch {
    $('advent-error').textContent = 'The Advent effects could not load. Reload to try again.';
  }
}

function renderDev() {
  $('dev-mode').checked = devMode;
  $('dev-controls').hidden = !devMode;
  $('calendar-mode').value = calendarMode;
  $('dev-day-state').value = dayOverrides[$('dev-day').value] || 'default';
  renderEffects();
  renderAdvent();
}

function setCalendarAccess(mode, overrides) {
  calendarMode = mode;
  dayOverrides = overrides;
  localStorage.setItem('advent_mode', mode);
  localStorage.setItem('advent_days', JSON.stringify(overrides));
  localStorage.removeItem('advent_override');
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
  picker.on('input:change', color => setColor(color.hexString.slice(1), false));
  picker.on('input:end', () => renderSlots());
  new ResizeObserver(() => {
    if (mount.clientWidth) picker.resize(Math.round(mount.clientWidth));
  }).observe(mount);
  showColor();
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
  localStorage.setItem('tree_palette', JSON.stringify(palette));
  play({ script: 'set_colors', key: 'custom', name: 'Custom palette', palette, path: palettePath(palette) });
}

let pokemon;
let pokemonLoading = false;
let pokemonLimit = 30;
let randomPokemon;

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
      return { id, name, palette: palettes[id]?.map(color => color.slice(1)) };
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
  const matches = randomPokemon ? [randomPokemon] : pokemon.filter(entry => entry.name.toLowerCase().includes(query) || String(entry.id) === query);
  $('pokemon-status').textContent = matches.length ? '' : 'No Pokémon found.';
  $('pokemon-more').hidden = matches.length <= pokemonLimit;
  $('pokemon-list').replaceChildren(...matches.slice(0, pokemonLimit).map(entry => {
    const key = 'pokemon-' + entry.id;
    const control = button('pokemon-card');
    control.dataset.effectKey = key;
    const image = document.createElement('img');
    image.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/' + entry.id + '.png';
    image.alt = '';
    image.loading = 'lazy';
    const palette = node('span', 'pokemon-palette');
    for (const color of entry.palette) {
      const swatch = node('span');
      swatch.style.setProperty('--swatch', '#' + color);
      palette.append(swatch);
    }
    control.append(image, node('span', 'effect-name', entry.name), palette);
    control.addEventListener('click', () => play({ script: 'set_colors', key, name: entry.name, palette: entry.palette,
      path: palettePath(entry.palette) + '&label=' + encodeURIComponent(entry.name) }));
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
const adventTabs = [...document.querySelectorAll('[data-advent]')];
for (const control of adventTabs) control.addEventListener('click', () => {
  adventView = control.dataset.advent;
  updateFilter(adventTabs, control);
  renderAdvent();
});

$('connection').addEventListener('click', () => password ? connect(password) : showConnect());
$('connect-form').addEventListener('submit', event => {
  event.preventDefault();
  connect($('password').value.trim(), true);
});
for (const id of ['power', 'header-power']) {
  $(id).addEventListener('click', () => chooseEffect(current.script === 'stop' ? lastPlayed : off));
}
$('settings-button').addEventListener('click', () => $('settings-dialog').showModal());
$('sign-out').addEventListener('click', () => {
  signOut();
  $('settings-dialog').close();
  toast('Tree disconnected.');
});
$('dev-mode').addEventListener('change', event => {
  devMode = event.target.checked;
  localStorage.setItem('tree_dev_mode', devMode);
  renderDev();
});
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
    localStorage.removeItem('advent_opened');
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
});
$('brightness').addEventListener('input', event => {
  if (!picker) return;
  $('color-error').textContent = '';
  picker.color.set({ v: Number(event.target.value) });
  setColor(picker.color.hexString.slice(1), false);
});
$('clear-colors').addEventListener('click', () => {
  selectedColors = [];
  activeColor = 0;
  localStorage.removeItem('tree_palette');
  $('color-error').textContent = '';
  picker?.color.set('#ffc377');
  renderSlots();
  showColor();
});
$('apply-colors').addEventListener('click', applyPalette);
$('pokemon-search').addEventListener('input', () => {
  pokemonLimit = 30;
  randomPokemon = null;
  renderPokemon();
});
$('pokemon-random').addEventListener('click', () => {
  randomPokemon = randomPokemon ? null : pokemon[Math.floor(Math.random() * pokemon.length)];
  $('pokemon-search').value = '';
  $('pokemon-random').lastChild.textContent = randomPokemon ? 'Show all' : 'Random';
  renderPokemon();
});
$('pokemon-more').addEventListener('click', () => {
  pokemonLimit += 30;
  renderPokemon();
});

window.addEventListener('hashchange', switchPage);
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
window.addEventListener('online', () => { if (password && !online) connect(password); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  renderAdvent();
  if (password && !document.querySelector('dialog[open]')) connect(password);
});

renderDev();
renderSlots();
showColor();
switchPage();
syncPlayback();
loadAdvent().then(() => { if (password) connect(password); });

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
