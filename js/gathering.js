import { getStored, setStored } from './storage.js';
import { initTreePreview } from './tree-preview.js';
import { audioCues, gatheringAudio } from './gathering-audio.js';
import { saberModel } from './gathering-model.js';
import { saberMotion } from './gathering-motion.js';
import { addPreviewClash, abilities, gatheringEffect, makeSaberPreview, newSaber, sequences } from './gathering-preview.js';
import { bladeDetails, blades, crystals, defaultDisplay, defaultSaber, displayStyles, families, kyber,
  legends, legendarySaber, normalizeDisplay, normalizeSaber, partEffects, partNames, partsFor, validSaber } from './gathering-design.js';
import { button, element, orbit, sliderGrid } from './gathering-controls.js';

const steps = ['crystal', 'family', 'assembly', 'blade', 'review'];
const motionModes = ['wield', 'force', 'duel'];
const scopeModes = [...steps, ...motionModes, 'gallery', 'vault', 'display'];
const strikes = [
  ['Side slash', 'horizontal', [1, 0, 0]], ['Rising strike', 'vertical', [0, 1, 0]], ['Overhead strike', 'vertical', [0, -1, 0]],
  ['Angled slash', 'diagonal', [.65, .65, .39]], ['Thrust', 'thrust', [0, 0, 1]], ['Block', 'block', [0, 0, 1]],
];
const symbols = ['↗', '↙', '⚡', '✚', '◇', '◌', '✦', '☾'];
const drills = {
  push: ['Push the phone away from you.', 'thrust', -1], pull: ['Draw the phone toward you.', 'thrust', 1],
  lightning: ['Flick your wrist diagonally.', 'diagonal'], heal: ['Lift the tip of the phone.', 'vertical', 1],
  stasis: ['Hold the phone still.', 'hold'], choke: ['Flick the tip downward.', 'vertical', -1],
  repulse: ['Flick your wrist to either side.', 'horizontal'], meditation: ['Hold the phone still and breathe.', 'hold'],
};
const duelModes = { free: 'Free Duel', five: 'First to Five', timed: 'Timed Duel', sides: 'Jedi versus Sith' };
const bladeSliders = { length: 'Length', width: 'Width', stability: 'Stability', intensity: 'Plasma', tint: 'White core' };
const displaySliders = { brightness: 'Brightness', speed: 'Speed', intensity: 'Energy intensity', particles: 'Particles', stability: 'Stability', frequency: 'Signature events' };
const volumeLabels = { master: 'Master', music: 'Music', ambient: 'Ambience', effects: 'Effects', hum: 'Saber hum' };
const soundDefaults = { master: .65, music: .22, ambient: .33, effects: .62, hum: .58 };
const now = () => performance.now() / 1000;
const ident = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, '0')).join('');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function stored(key, fallback) {
  try { return JSON.parse(getStored(key)) ?? fallback; } catch { return fallback; }
}

function savedSabers() {
  const value = stored('gathering_collection', []);
  if (!Array.isArray(value)) return [];
  return value.filter(item => typeof item?.name === 'string' && item.name.length <= 40 && validSaber(item.config)).slice(0, 32)
    .map(item => ({ id: /^[a-f0-9]{32}$/.test(item.id || '') ? item.id : ident(), name: item.name, owner: item.owner || 'Household',
      created: item.created || new Date().toISOString(), version: 2, favorite: item.favorite === true, config: normalizeSaber(item.config) }));
}

export function makeGathering(dialog, tree, leave) {
  const $ = id => dialog.querySelector('#gathering-' + id);
  const state = { sabers: [newSaber(), newSaber({ ...defaultSaber, crystal: 'red' })], slot: 0,
    scene: 'entrance', display: null, duel: false, events: [], revision: 0 };
  const view = initTreePreview($('tree'));
  const model = saberModel($('model'));
  const preview = { ...gatheringEffect, preview: makeSaberPreview(state) };
  const audio = gatheringAudio();
  let mode = 'entrance', history = [], reached = 0, part = 0, inspect = .54, tilt = -.12, installed = new Set();
  let crystal = 'blue', family = 0, pendingPart, ability = 'push', drill, repetitions = 0;
  let saved = savedSabers(), activeSave, saveQueue = Promise.resolve();
  let vault = getStored('gathering_vault');
  if (!/^[a-f0-9]{32}$/.test(vault || '')) { vault = ident(); setStored('gathering_vault', vault); }
  let display = normalizeDisplay(stored('gathering_display', defaultDisplay));
  let audioOn = getStored('gathering_sound') !== 'off';
  let levels = { ...soundDefaults, ...stored('gathering_levels', {}) };
  let reduce = getStored('gathering_reduced') === 'on';
  let sensitivity = stored('gathering_sensitivity', .56), bladePreview = true;
  let pointer, hold, held = false, ritualTimer;
  let ceremonyTimers = [], ceremonyPending = false, firstIgnition = true;
  const lastStrike = new Map();
  let motionEnabled = false, motionRun = 0, calibrating = false, sensorReady = false, classify, sensorTimeout;
  let pose, lastMotionAudio = 0, lastUpright = 0, lastOrientation = 0, motionMessage = '', portraitLocked = false;
  let impactTimer, action = 0, trainingTime;
  let session, joining, releasing, sending, pollTimer, heartbeat, reconnectTimer, linkGeneration = 0;
  let requestedSlot = 0, room = '', sessionToken = ident(), pending = [], wantedLive = true, notice;
  if (saved.length) setStored('gathering_collection', JSON.stringify(saved));
  const saber = () => state.sabers[state.slot];
  const config = () => saber().config;
  const feedback = message => { $('feedback').textContent = message; };
  const network = message => { $('tree-status').textContent = message; };
  const vibrate = pattern => { if (!reduce && !reducedMotion.matches) navigator.vibrate?.(pattern); };
  const pitch = () => (kyber.indexOf(config().crystal) - 3) * .6 +
    (({ vader: -4, kylo: -2, maul: -1, ahsoka: 2, darksaber: -3 })[config().signature] ?? config().parts[3]);
  const panel = screen => dialog.querySelector(`[data-panel="${screen}"]`);
  for (const [screen, actions] of Object.entries({ crystal: ['select-crystal'], family: ['select-family'],
    assembly: ['install', 'finish-hilt'], blade: ['seal-hilt'], review: ['ceremony', 'review-save'],
    wield: [], force: ['cast', 'arm'], display: ['display'] })) {
    const page = panel(screen);
    const buttons = actions.map($);
    const content = element('div', 'gathering-panel-scroll');
    const footer = element('div', 'gathering-panel-footer');
    for (const child of [...page.children]) if (child.tagName !== 'H3' && !buttons.includes(child)) content.append(child);
    footer.append(...buttons);
    page.append(content, footer);
    page.classList.add('gathering-guided');
  }
  const leaveEditing = () => {
    if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) document.activeElement.blur();
  };

  function redraw() {
    state.revision++;
    if (!session?.live) view.setFrame(undefined);
  }

  function previewEvent(kind, limit, data = {}) {
    state.events = [...state.events.filter(entry => now() - entry.time < entry.limit),
      { kind, limit, time: now(), crystal: config().crystal, ...data }].slice(-8);
    redraw();
  }

  function go(next, remember = true) {
    if (next === mode && remember) return;
    if (ceremonyPending && next !== 'review' && next !== 'wield') cancelCeremony(true);
    if (remember && mode !== next) history.push(mode);
    leaveEditing();
    if (mode === 'force' && next !== mode) stopTraining();
    if (session?.snapshot.arena && !['duel', 'settings'].includes(next)) leaveDuel();
    $('impact').hidden = true;
    mode = next;
    dialog.dataset.mode = mode;
    syncPortrait();
    const step = steps.indexOf(mode);
    reached = Math.max(reached, step);
    $('progress').hidden = step < 0;
    for (const [index, control] of [...$('progress').children].entries()) {
      control.disabled = index > reached;
      if (index === step) control.setAttribute('aria-current', 'step');
      else control.removeAttribute('aria-current');
    }
    for (const candidate of dialog.querySelectorAll('[data-panel]')) candidate.hidden = candidate.dataset.panel !== mode;
    $('scope').hidden = !scopeModes.includes(mode);
    $('hand-controls').hidden = !motionModes.includes(mode);
    $('ignite').hidden = mode === 'force' || mode === 'duel';
    $('rotate').hidden = mode === 'crystal' || motionModes.includes(mode);
    $('back').hidden = next === 'entrance';
    if (mode === 'crystal') highlightCrystal(crystal, true);
    if (mode === 'assembly') drawParts();
    if (mode === 'blade') syncBlade();
    if (mode === 'review') drawReview();
    if (mode === 'vault') drawCollection();
    if (mode === 'gallery') drawGallery();
    if (mode === 'display') { $('display-style').value = display.style; displayGrid(); }
    audio.ambient(!document.hidden && ['entrance', ...steps, 'gallery', 'vault'].includes(mode));
    audio.hum(!document.hidden && saber().active && !ceremonyPending && !state.display && motionModes.includes(mode), 0, pitch());
    if (mode !== 'entrance') {
      const page = panel(mode);
      (page.querySelector('.gathering-panel-scroll') || page).scrollTop = 0;
      const heading = panel(mode).querySelector('h3');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    render();
    redraw();
  }

  function render() {
    const entry = saber();
    const data = entry.config;
    const active = entry.active && (!entry.ceremony || now() - entry.changed >= 3.5);
    const hue = key => '#' + (key === 'black' ? 'bbc5e8' : crystals[key][1]);
    dialog.style.setProperty('--blade', hue(data.crystal));
    dialog.style.setProperty('--blade-secondary', hue(data.secondary));
    dialog.toggleAttribute('data-reduced', reduce);
    drawModel(active);
    $('color-name').textContent = crystals[data.crystal][0] + (['dual', 'double'].includes(data.blade) ? ' / ' + crystals[data.secondary][0] : '');
    $('configuration').textContent = `${blades[data.blade]} · ${Math.round(data.settings.stability * 100)}% stability`;
    $('blade-status').textContent = ceremonyPending ? 'Ignition sequence' : state.display ? 'Ambient display' : active ? 'Blade ignited' : 'Crystal resonance';
    $('ignite').textContent = active ? 'Retract blade' : 'Ignite blade';
    $('ceremony').disabled = ceremonyPending;
    $('ceremony').textContent = active ? 'Enter wielding mode' : firstIgnition ? 'Begin ignition ceremony' : 'Ignite lightsaber';
    $('calibrate').hidden = !motionEnabled;
    $('sound').setAttribute('aria-pressed', String(audioOn && audio.count() > 0));
    $('sound').setAttribute('aria-label', audio.count() ? 'Workshop sound' : 'Set up workshop recordings');
    $('motion').setAttribute('aria-pressed', String(motionEnabled));
    $('motion').textContent = motionEnabled ? 'Disable motion' : 'Enable motion controls';
    $('signal').hidden = !motionEnabled || calibrating;
    $('motion-status').textContent = motionMessage || (motionEnabled ? (calibrating ? 'Hold comfortably to calibrate.' : 'Motion ready')
      : isSecureContext ? 'Touch controls are ready.' : 'Motion requires HTTPS. Touch controls are ready.');
    $('join').disabled = Boolean(joining);
    $('join').textContent = session ? 'Leave tree' : joining ? 'Connecting…' : 'Join tree';
    arenaStatus();
  }

  function drawModel(active = saber().active && (!saber().ceremony || now() - saber().changed >= 3.5)) {
    const tracking = motionModes.includes(mode) && motionEnabled && !calibrating && pose;
    model.update(config(), mode, { yaw: tracking ? .40 + pose.yaw : inspect, pitch: tracking ? -.12 + pose.pitch : tilt,
      roll: tracking ? pose.roll : 0,
      visible: active || (mode === 'blade' && bladePreview), part, pending: pendingPart, installed, reduced: reduce });
  }

  function configure(next, command = 'config', extra = {}) {
    saber().config = normalizeSaber(next);
    state.scene = 'saber';
    state.display = null;
    if (command !== 'config') { saber().active = false; saber().changed = null; }
    if (command) send({ command, config: config(), ...extra });
    redraw();
    render();
  }

  function highlightCrystal(key, quiet = false) {
    if (!kyber.includes(key)) return;
    crystal = key;
    crystalRing.show(key);
    if (quiet && key === config().crystal && state.scene !== 'entrance') return;
    configure({ ...config(), crystal: key, signature: '' }, 'crystal');
    previewEvent('preview', .94);
    audio.unlock();
    if (!quiet) { audio.cue('move', .44); audio.cue('crystal', .7, kyber.indexOf(key) - 4); }
  }

  function crystalCaption(key) {
    const [label, hex, stats, description] = crystals[key];
    $('crystal-title').textContent = label + ' kyber crystal';
    $('crystal-stat').textContent = '#' + hex.toUpperCase() + ' · ' + stats;
    $('crystal-detail').textContent = description;
  }

  const crystalRing = orbit($('crystals'), kyber.map(key => [key, crystals[key][0], crystals[key][1],
    new URL(`../assets/gathering/kyber/${key}.webp`, import.meta.url)]), highlightCrystal, crystalCaption);
  $('prev-crystal').onclick = () => crystalRing.step(-1);
  $('next-crystal').onclick = () => crystalRing.step(1);
  $('select-crystal').onclick = () => {
    configure(config(), 'confirm'); previewEvent('confirm', 1.2); audio.cue('confirm', .8, pitch());
    go('family');
  };

  function chooseFamily(index) {
    family = index;
    configure({ ...config(), family: index, parts: Array(8).fill(index), signature: '' });
    for (const [value, item] of [...$('families').children].entries()) item.setAttribute('aria-pressed', String(value === index));
    audio.cue('move', .56, index);
  }

  for (const [index, [name, description, finish]] of families.entries()) {
    const control = button('', () => chooseFamily(index));
    control.className = 'gathering-family';
    const sample = element('i', 'gathering-mini');
    sample.style.setProperty('--material', finish);
    control.append(sample, element('strong', '', name), element('small', '', description));
    $('families').append(control);
  }
  $('select-family').onclick = () => {
    chooseFamily(family); installed.clear(); pendingPart = undefined; part = 0;
    saber().fitted = 0; go('assembly');
  };

  function drawParts() {
    $('part-progress').textContent = `${installed.size} of ${partNames.length} components installed`;
    $('parts').replaceChildren(...partNames.map((label, index) => {
      const selector = button((installed.has(index) ? '✓ ' : '') + label, () => {
        part = index; pendingPart = undefined; drawParts(); render(); audio.cue('move', .43);
        $('parts').children[index].focus();
      });
      selector.setAttribute('aria-pressed', String(index === part));
      return selector;
    }));
    $('part-options').replaceChildren(...partsFor(part).map((name, value) => {
      const selector = button(name, () => {
        pendingPart = value;
        drawParts(); render(); audio.cue('part', .43, value);
        $('part-options').children[value].focus();
      });
      selector.setAttribute('aria-pressed', String(value === (pendingPart ?? config().parts[part])));
      return selector;
    }));
    $('part-detail').textContent = partsFor(part)[pendingPart ?? config().parts[part]] + ' · ' + partEffects[part];
    $('install').textContent = 'Install ' + partNames[part].toLowerCase();
  }

  $('install').onclick = () => {
    const index = part;
    const parts = [...config().parts];
    parts[part] = pendingPart ?? parts[part];
    installed.add(part);
    saber().fitted = installed.size;
    configure({ ...config(), parts, signature: '' }, 'part', { part });
    previewEvent('part', .88, { part });
    audio.cue('part', .8, parts[part]); vibrate(18);
    pendingPart = undefined;
    const next = partNames.findIndex((_, i) => !installed.has(i));
    if (next >= 0) part = next;
    drawParts(); render();
    feedback(partNames[index] + ' locked in place.');
  };
  $('finish-hilt').onclick = () => go('blade');

  function tuning(key, value, commit, secondary = false) {
    const field = secondary ? 'secondarySettings' : 'settings';
    configure({ ...config(), [field]: { ...config()[field], [key]: value }, signature: '' }, commit ? 'config' : null);
  }
  const bladeGrid = sliderGrid($('blade-tuning'), bladeSliders, () => config().settings, tuning);
  const offhandGrid = sliderGrid($('offhand-tuning'), bladeSliders, () => config().secondarySettings, (...args) => tuning(...args, true));
  const offhandParts = partNames.map((name, index) => {
    const label = element('label', 'gathering-field', name), select = element('select');
    for (const [value, title] of partsFor(index).entries()) select.add(new Option(title, value));
    select.onchange = () => {
      const secondaryParts = [...config().secondaryParts]; secondaryParts[index] = Number(select.value);
      configure({ ...config(), secondaryParts }); audio.cue('part', .63, Number(select.value));
    };
    label.append(select); $('offhand-parts').append(label);
    return select;
  });

  function syncBlade() {
    for (const item of $('blades').children) item.setAttribute('aria-pressed', String(item.dataset.value === config().blade));
    $('secondary-field').hidden = !['dual', 'double'].includes(config().blade);
    $('offhand').hidden = config().blade !== 'dual';
    $('secondary').value = config().secondary;
    $('blade-detail').textContent = bladeDetails[config().blade];
    for (const [index, select] of offhandParts.entries()) select.value = config().secondaryParts[index];
    bladeGrid(); offhandGrid();
  }
  for (const [kind, name] of Object.entries(blades)) {
    const select = button(name, () => { configure({ ...config(), blade: kind, signature: '' }); syncBlade(); audio.cue('move', .54); });
    select.dataset.value = kind; $('blades').append(select);
  }
  for (const key of kyber) $('secondary').add(new Option(crystals[key][0], key));
  $('secondary').onchange = () => { configure({ ...config(), secondary: $('secondary').value }); audio.cue('crystal', .5); };
  $('blade-preview').onclick = () => {
    bladePreview = !bladePreview;
    $('blade-preview').setAttribute('aria-pressed', String(bladePreview));
    $('blade-preview').textContent = bladePreview ? 'Hide preview blade' : 'Show preview blade';
    drawModel();
  };
  $('seal-hilt').onclick = () => {
    configure(config(), 'assemble'); previewEvent('assemble', 1.32); audio.cue('lock', .85); vibrate([17, 30, 24]); go('review');
  };

  function drawReview() {
    const data = config();
    const list = element('ul', 'gathering-review-list');
    for (const [index, value] of data.parts.entries()) list.append(element('li', '', partsFor(index)[value]));
    $('review').replaceChildren(element('p', '', `${crystals[data.crystal][0]} · ${families[data.family][0]} · ${blades[data.blade]}`), list);
  }

  function ignition(active, ceremony = false) {
    const entry = saber();
    if (entry.active === active) return;
    audio.unlock();
    entry.active = active; entry.changed = now(); entry.upright = 0;
    entry.ceremony = ceremony;
    state.scene = 'saber';
    state.display = null;
    send({ command: active ? 'ignite' : 'retract', ceremony, timestamp: Date.now() });
    if (!ceremony) {
      audio.cue(active ? 'ignite' : 'retract', .82, pitch()); audio.hum(active && dialog.open, 0, pitch());
      vibrate(active ? [20, 25, 28] : 20);
    }
    render(); redraw();
  }

  function cancelCeremony(retract) {
    for (const timer of ceremonyTimers) clearTimeout(timer);
    ceremonyTimers = [];
    const pendingCeremony = ceremonyPending;
    ceremonyPending = false;
    if (pendingCeremony && retract) ignition(false);
  }

  $('ceremony').onclick = () => {
    if (saber().active) { go('wield'); return; }
    const ceremonial = firstIgnition;
    firstIgnition = false;
    if (!ceremonial) { ignition(true); go('wield'); return; }
    ceremonyPending = true;
    ignition(true, true);
    audio.ambient(false);
    $('ceremony-caption').textContent = 'Drawing energy into the core…';
    audio.cue('build', .86);
    const cues = [
      [1000, 'Crystal resonance rising.', 'rise'], [2500, 'Power assembly locked.', 'lock'],
      [3500, 'Blade extending.', 'ignite'], [4350, 'Plasma field expanding.', 'confirm'],
      [5800, 'Blade stable.', ''],
    ];
    ceremonyTimers = cues.map(([time, caption, cue]) => setTimeout(() => {
      if (!dialog.open) return;
      $('ceremony-caption').textContent = caption;
      if (cue) audio.cue(cue, .8, pitch());
      if (cue === 'lock' || cue === 'ignite') vibrate([20, 25, 31]);
      if (time === 5800) { cancelCeremony(false); go('wield'); }
      render();
    }, time));
  };

  function trigger(kind, input = {}) {
    const moment = now();
    const force = abilities[kind], secret = sequences[kind];
    const command = force ? 'force' : secret ? 'sequence' : 'gesture';
    if (moment - (lastStrike.get(command) ?? -Infinity) < .155 || ceremonyPending) return false;
    if (mode === 'duel' && !session?.snapshot.arena?.playing) { feedback('Ready up on both devices to start the duel.'); return false; }
    if (!force && !secret && !saber().active) { feedback('Ignite your saber to send a strike.'); return; }
    if (kind === 'purify' && config().crystal !== 'red') { feedback('Purification starts with a red crystal.'); return; }
    if (kind === 'bleed' && config().crystal === 'red') { feedback('Choose a crystal that has yet to bleed.'); return; }
    lastStrike.set(command, moment);
    const direction = input.direction || 1, strength = input.strength ?? .7, vector = input.vector || [direction, 0, 0];
    const limit = force?.[1] || secret?.[1] || 1.28;
    const event = { kind, limit, time: moment, direction, strength, vector, crystal: config().crystal, blade: config().blade, slot: state.slot, duel: state.duel };
    state.scene = 'saber';
    if (secret) state.events = state.events.filter(item => !Object.hasOwn(sequences, item.kind));
    if (state.duel && !force && !secret) addPreviewClash(state.events, event);
    state.events = [...state.events, event].slice(-8);
    if (kind === 'bleed' || kind === 'purify') saber().config = { ...config(), crystal: kind === 'bleed' ? 'red' : 'white' };
    const id = ++action;
    send({ command, kind, direction, strength, vector,
      angle: saber().orientation, action: id });
    audio.unlock(); audio.cue(kind, strength, pitch());
    vibrate(force ? [12, 20, 14] : 18);
    const title = force?.[0] || secret?.[0] || ({ horizontal: 'Side slash', vertical: direction < 0 ? 'Overhead strike' : 'Rising strike', diagonal: 'Angled slash', thrust: 'Thrust', block: 'Block' })[kind];
    if (motionModes.includes(mode)) {
      $('action-name').textContent = title;
      $('impact').hidden = false;
      acknowledge(id, session ? 'Sending to ' + session.connection.name : 'Preview');
      $('impact').getAnimations().forEach(animation => animation.cancel());
      if (!reduce && !reducedMotion.matches) $('impact').animate([{ opacity: .48, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 145 });
      if (!force && !secret) model.strike(vector, strength);
    } else {
      feedback(title);
    }
    render(); redraw();
    return true;
  }

  function acknowledge(id, message) {
    if (id !== action || $('impact').hidden) return;
    $('action-link').textContent = message;
    clearTimeout(impactTimer);
    impactTimer = setTimeout(() => { $('impact').hidden = true; }, 1800);
  }

  function gesture(input, sensor = false) {
    if (mode !== 'force') { trigger(input.kind, input); return; }
    if (!sensor) { castForce(input); return; }
    if (!drill || performance.now() < drill.next) return;
    const [prompt, kind, direction] = drills[ability];
    if (kind === 'hold') return;
    if (input.kind === kind && (!direction || input.direction === direction)) completeTraining(input);
    else $('training-status').textContent = 'Try again. ' + prompt;
  }

  const forceOptions = Object.entries(abilities).map(([key, [name]], index) => {
    const option = button(name, () => selectForce(key));
    option.prepend(element('span', '', symbols[index] + ' '));
    $('abilities').append(option);
    return [key, option];
  });
  function selectForce(key, animate = true) {
    if (key !== ability) { repetitions = 0; stopTraining(); }
    ability = key;
    for (const [id, option] of forceOptions) option.setAttribute('aria-pressed', String(key === id));
    $('ability-title').textContent = abilities[key][0];
    $('ability-detail').textContent = abilities[key][2] + '.';
    $('force-symbol').textContent = symbols[Object.keys(abilities).indexOf(key)];
    trainingPrompt(drills[key][0]);
    if (animate) audio.cue('move', .47);
  }

  function trainingPrompt(message) {
    $('training-status').textContent = message;
    $('training-progress').value = repetitions / 3;
  }

  function stopTraining() {
    drill = undefined;
    clearTimeout(trainingTime);
    $('arm').setAttribute('aria-pressed', 'false');
    $('arm').textContent = 'Train with motion';
  }

  function castForce(input = {}) {
    if (trigger(ability, input)) trainingPrompt(abilities[ability][0] + ' cast. ' + drills[ability][0]);
  }

  function completeTraining(input) {
    if (!trigger(ability, input)) return;
    repetitions++;
    if (repetitions === 3) { stopTraining(); trainingPrompt('Training complete. Three successful casts.'); return; }
    drill.next = performance.now() + 900;
    drill.hold = undefined;
    trainingPrompt(`${repetitions} of 3 casts. ${drills[ability][0]}`);
  }
  $('cast').onclick = () => castForce();
  $('arm').onclick = async () => {
    if (drill) { stopTraining(); trainingPrompt(drills[ability][0]); return; }
    if (!motionEnabled && !(await enableMotion())) { trainingPrompt('Motion is unavailable. Use Cast ability to practice.'); return; }
    if (mode !== 'force') return;
    repetitions = 0;
    drill = { next: 0 };
    $('arm').setAttribute('aria-pressed', 'true');
    $('arm').textContent = 'End training';
    trainingPrompt(calibrating ? 'Hold comfortably to calibrate.' : '0 of 3 casts. ' + drills[ability][0]);
    trainingTime = setTimeout(() => { stopTraining(); trainingPrompt('Training timed out. Start again when ready.'); }, 45000);
  };

  let sentAngle = 0;
  function screenAngle() { return window.screen.orientation?.angle ?? Number(window.orientation || 0); }

  function syncPortrait() {
    const compensate = motionEnabled && motionModes.includes(mode) && navigator.maxTouchPoints > 0 && innerWidth > innerHeight;
    dialog.toggleAttribute('data-portrait', compensate);
    if (compensate) dialog.style.setProperty('--portrait-turn', (screenAngle() === 270 || screenAngle() === -90 ? -90 : 90) + 'deg');
  }

  function onMotion(event) {
    if (document.hidden || !dialog.open || !motionModes.includes(mode)) return;
    if (document.activeElement?.matches('input, textarea, select, [contenteditable="true"]')) return;
    const timestamp = performance.now();
    const angle = dialog.hasAttribute('data-portrait') ? 0 : screenAngle();
    const result = classify(event, timestamp, angle * Math.PI / 180);
    if (!result) return;
    if (!sensorReady) { sensorReady = true; clearTimeout(sensorTimeout); }
    const fitting = Boolean(result.calibrating);
    if (fitting !== calibrating) {
      calibrating = fitting; render();
      if (!fitting && drill) trainingPrompt('0 of 3 casts. ' + drills[ability][0]);
    }
    if (fitting) return;
    pose = result.pose;
    drawModel();
    $('signal').style.setProperty('--swing-level', Math.round(result.energy * 100) + '%');
    if (timestamp - lastMotionAudio > 66) {
      lastMotionAudio = timestamp;
      audio.hum(saber().active, result.energy, pitch());
    }
    if (mode === 'force' && drill && drills[ability][1] === 'hold' && timestamp >= drill.next) {
      drill.hold = result.steady ? drill.hold ?? timestamp : undefined;
      const progress = Math.min(1, (timestamp - (drill.hold ?? timestamp)) / 750);
      $('training-progress').value = (repetitions + progress) / 3;
      if (progress === 1) completeTraining({ strength: .74 });
    }
    if (saber().active) saber().orientation = pose.roll;
    if (result.strike && (saber().active || mode === 'force')) gesture(result.strike, true);
    if (result.upright && timestamp - lastUpright > 975 && saber().active) {
      saber().upright = now() + 1.8; lastUpright = timestamp;
      send({ command: 'upright' });
    }
    if (saber().active && !result.strike && timestamp - lastOrientation > 230 && Math.abs(pose.roll - sentAngle) > .085) {
      lastOrientation = timestamp;
      sentAngle = pose.roll;
      send({ command: 'orientation', angle: pose.roll });
    }
  }

  function startCalibration() {
    leaveEditing();
    classify = saberMotion({ sensitivity: () => sensitivity });
    pose = undefined;
    calibrating = true;
    motionMessage = '';
    render();
  }

  function stopMotion() {
    motionRun++;
    window.removeEventListener('devicemotion', onMotion);
    clearTimeout(sensorTimeout);
    if (portraitLocked) screen.orientation?.unlock?.();
    portraitLocked = false;
    pose = undefined;
    stopTraining();
    motionEnabled = sensorReady = calibrating = false;
    motionMessage = '';
    syncPortrait();
  }

  async function enableMotion() {
    if (motionEnabled) { stopMotion(); audio.hum(saber().active, 0, pitch()); render(); return; }
    if (!isSecureContext || !window.DeviceMotionEvent) { motionMessage = 'Motion is unavailable here. Use touch controls.'; render(); return false; }
    audio.unlock();
    leaveEditing();
    const run = ++motionRun;
    try {
      const permission = DeviceMotionEvent.requestPermission?.() ?? 'granted';
      const lock = screen.orientation?.lock?.('portrait-primary')?.catch(() => false);
      if (await permission !== 'granted') {
        lock?.then(result => { if (result !== false) screen.orientation.unlock?.(); });
        motionMessage = 'Motion access was denied. Use touch controls.'; return false;
      }
      if (run !== motionRun || !dialog.open) return false;
      lock?.then(result => {
        if (result === false) return;
        if (run === motionRun && dialog.open) portraitLocked = true;
        else screen.orientation.unlock?.();
      });
    } catch {
      motionMessage = 'Motion permissions could not be requested. Use touch controls.'; return false;
    } finally {
      if (motionMessage && !motionEnabled) render();
    }
    motionEnabled = true;
    syncPortrait();
    startCalibration();
    window.addEventListener('devicemotion', onMotion, { passive: true });
    sensorTimeout = setTimeout(() => {
      if (sensorReady) return;
      stopMotion(); motionMessage = 'No motion data received. Use touch controls.';
      if (mode === 'force') trainingPrompt('Motion is unavailable. Use Cast ability to practice.');
      render();
    }, 4000);
    return true;
  }
  $('motion').onclick = enableMotion;
  $('calibrate').onclick = startCalibration;
  window.addEventListener('resize', syncPortrait, { passive: true });
  screen.orientation?.addEventListener('change', syncPortrait);
  $('settings-calibrate').onclick = () => { go('wield'); if (motionEnabled) startCalibration(); else enableMotion(); };

  $('drag').onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, started: event.timeStamp, inspect, tilt };
    $('drag').setPointerCapture(event.pointerId);
  };
  $('drag').onpointermove = event => {
    if (pointer?.id !== event.pointerId || motionModes.includes(mode)) return;
    inspect = pointer.inspect + (event.clientX - pointer.x) * .018;
    tilt = Math.max(-.8, Math.min(.8, pointer.tilt + (event.clientY - pointer.y) * .009));
    drawModel();
  };
  $('drag').onpointerup = event => {
    if (pointer?.id !== event.pointerId) return;
    const start = pointer;
    pointer = undefined;
    if (!motionModes.includes(mode)) return;
    let dx = event.clientX - start.x, dy = start.y - event.clientY;
    if (dialog.hasAttribute('data-portrait')) [dx, dy] = (screenAngle() === 270 || screenAngle() === -90) ? [dy, -dx] : [-dy, dx];
    const distance = Math.hypot(dx, dy);
    const diagonal = Math.min(Math.abs(dx), Math.abs(dy)) > .55 * Math.max(Math.abs(dx), Math.abs(dy));
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const kind = distance < 22 ? 'thrust' : diagonal ? 'diagonal' : horizontal ? 'horizontal' : 'vertical';
    const vector = distance < 22 ? [0, 0, 1] : [dx / distance, dy / distance, diagonal ? .35 : 0];
    gesture({ kind, direction: Math.sign(horizontal ? dx : dy) || 1, vector,
      strength: Math.min(1, .39 + distance / Math.max(128, event.timeStamp - start.started) * .58) });
  };
  $('drag').onpointercancel = () => { pointer = undefined; };
  $('rotate').onclick = () => { inspect += Math.PI * .45; render(); audio.cue('move', .42); };
  $('ignite').onpointerdown = () => {
    held = false;
    if (saber().active) hold = setTimeout(() => { held = true; ignition(false); }, 520);
  };
  $('ignite').onpointerup = $('ignite').onpointercancel = $('ignite').onpointerleave = () => clearTimeout(hold);
  $('ignite').onclick = () => { if (!held) ignition(!saber().active); held = false; };
  for (const panel of dialog.querySelectorAll('[data-strikes]')) {
    for (const [name, kind, vector] of strikes) panel.append(button(name, () => trigger(kind, { vector, direction: Math.sign(vector[1]) || 1 })));
  }

  function equip(item, entryMode = 'wield') {
    activeSave = item.id;
    $('name').value = item.name;
    const entry = saber(); entry.active = false; entry.changed = null;
    configure(item.config, 'assemble');
    installed = new Set(partNames.map((_, index) => index));
    firstIgnition = true;
    go(entryMode);
  }

  function saveCollection() {
    const persisted = setStored('gathering_collection', JSON.stringify(saved));
    $('storage-status').textContent = persisted ? '' : 'Browser storage is unavailable.';
    drawCollection();
    const connection = session?.connection || tree();
    if (!connection?.collection) return;
    const items = [...saved];
    saveQueue = saveQueue.then(() => connection.collection(vault, items)).catch(() => {
      $('storage-status').textContent = 'Saved on this device. The tree vault is unavailable.';
    });
  }

  async function loadCollection(connection) {
    try {
      const items = await connection.collection(vault);
      if (!Array.isArray(items)) return;
      const known = new Set(saved.map(item => item.id));
      for (const item of items) if (!known.has(item.id) && validSaber(item.config) && saved.length < 32) saved.push(item);
      setStored('gathering_collection', JSON.stringify(saved));
      if (dialog.open && mode === 'vault') drawCollection();
    } catch { /* The local collection remains usable while the tree is unavailable. */ }
  }

  function saveSaber() {
    const name = $('name').value.trim();
    if (!name) { feedback('Enter a name for your lightsaber.'); $('name').focus(); return; }
    const index = saved.findIndex(item => item.id === activeSave);
    if (index < 0 && saved.length >= 32) { feedback('The vault is full.'); return; }
    const item = { id: index < 0 ? ident() : activeSave, owner: $('owner').value.trim() || 'Household', name,
      config: config(), created: index < 0 ? new Date().toISOString() : saved[index].created, version: 2, favorite: index >= 0 && saved[index].favorite };
    activeSave = item.id;
    if (index < 0) saved.unshift(item); else saved[index] = item;
    saveCollection(); feedback(name + ' saved to the vault.');
  }

  function card(title, detail, hue, actions, parts) {
    const item = element('article', 'gathering-saber-card');
    item.style.setProperty('--card-hue', '#' + hue);
    const controls = element('div', 'gathering-actions');
    controls.append(...actions.map(([text, run]) => button(text, run)));
    if (parts) {
      const specimen = element('div', 'gathering-specimen');
      specimen.setAttribute('aria-hidden', 'true');
      for (const [index, part] of parts.slice(0, 5).entries()) {
        const section = element('i');
        section.style.setProperty('--alloy', families[part][2]);
        section.style.setProperty('--section', [1.05, 1.55, .70, 2.20, .76][index]);
        section.dataset.style = part;
        specimen.append(section);
      }
      item.append(specimen);
    }
    item.append(element('h4', '', title), element('p', '', detail), controls);
    return item;
  }

  function drawCollection() {
    const owner = $('owner').value.trim();
    const items = saved.filter(item => !owner || item.owner === owner).sort((a, b) => Number(b.favorite) - Number(a.favorite));
    if (!items.length) { $('saved').replaceChildren(element('p', '', 'No lightsabers saved for this profile.')); return; }
    $('saved').replaceChildren(...items.map(item => card(item.name, `${item.owner} · ${crystals[item.config.crystal][0]} · ${blades[item.config.blade]}`, crystals[item.config.crystal][1], [
      ['Equip', () => equip(item)], ['Inspect', () => equip(item, 'review')], ['Edit', () => equip(item, 'assembly')],
      ['Rename', () => { equip(item, 'review'); $('name').select(); }],
      [item.favorite ? '★ Favorited' : '☆ Favorite', () => { item.favorite = !item.favorite; saveCollection(); }],
      ['Duplicate', () => {
        if (saved.length >= 32) { feedback('The vault is full.'); return; }
        saved.unshift({ ...item, id: ident(), name: item.name.slice(0, 35) + ' copy', created: new Date().toISOString(), favorite: false }); saveCollection();
      }],
      ['Delete', () => { saved = saved.filter(entry => entry.id !== item.id); saveCollection(); }],
      ['Display', () => equip(item, 'display')],
    ], item.config.parts)));
  }
  $('review-save').onclick = saveSaber;
  $('owner').value = getStored('gathering_owner') || '';
  $('owner').oninput = () => { setStored('gathering_owner', $('owner').value); drawCollection(); };

  function drawGallery() {
    const list = element('div', 'gathering-legend-list');
    for (const legend of legends) {
      const item = { name: legend.name, config: legendarySaber(legend) };
      list.append(card(legend.name, `${legend.affiliation} · ${blades[legend.blade]} · ${crystals[legend.crystal][0]}. ${legend.detail}`,
        crystals[legend.crystal][1], [
          ['Inspect', () => equip(item, 'review')],
          ['Equip', () => equip(item)],
          ['Preview effect', () => {
            equip(item, 'gallery'); ignition(true);
            feedback(legend.name + ' signature effect.');
            $('scope').scrollIntoView({ block: 'nearest' });
          }],
        ], legend.parts));
    }
    $('presets').replaceChildren(list);
    $('archives').hidden = getStored('gathering_archives') !== 'open';
  }
  let sealPresses = 0;
  $('seal').onclick = () => {
    if (++sealPresses < 5 && getStored('gathering_archives') !== 'open') { audio.cue('move', .26); return; }
    setStored('gathering_archives', 'open'); go('gallery'); $('archives').hidden = false; $('archives').open = true;
    $('archives').querySelector('summary').focus(); feedback('Hidden transmissions unlocked.');
  };
  for (const [id, [name]] of Object.entries(sequences)) {
    const control = button(name, () => trigger(id));
    if (id === 'bleed') {
      control.textContent = 'Hold to bleed crystal';
      control.onpointerdown = () => { ritualTimer = setTimeout(() => trigger(id, { strength: .86 }), 1300); };
      control.onpointerup = control.onpointerleave = control.onpointercancel = () => clearTimeout(ritualTimer);
      control.onclick = event => { if (!event.detail) trigger(id); };
    }
    $('sequences').append(control);
  }

  const displayGrid = sliderGrid($('display-tuning'), displaySliders, () => display, (key, value) => {
    display = { ...display, [key]: value }; if (state.display) { state.display = display; redraw(); }
  });
  for (const [id, name] of Object.entries(displayStyles)) $('display-style').add(new Option(name, id));
  $('display-style').onchange = () => { display.style = $('display-style').value; if (state.display) redraw(); };
  $('flash').checked = display.reduced;
  $('flash').onchange = () => { display.reduced = $('flash').checked; };
  $('display').onclick = () => {
    const entry = saber(); entry.active = true; entry.changed = now() - 1; entry.ceremony = false;
    state.display = { ...display }; state.scene = 'saber'; state.duel = false; state.events = [];
    setStored('gathering_display', JSON.stringify(display));
    audio.ambient(false); audio.hum(false);
    if (session) { send({ command: 'display', display }); feedback('Setting the tree to ambient display.'); }
    else feedback('Ambient display is playing in the preview. Join the tree to leave it running.');
    render(); redraw();
  };

  const volumeGrid = sliderGrid($('volumes'), volumeLabels, () => levels, (key, value, commit) => {
    levels[key] = value; audio.configure(levels);
    if (commit) setStored('gathering_levels', JSON.stringify(levels));
  });
  volumeGrid(); audio.configure(levels); audio.enable(audioOn);
  const sensitivityGrid = sliderGrid($('sensitivity'), { sensitivity: 'Swing sensitivity' }, () => ({ sensitivity }), (key, value, commit) => {
    sensitivity = value;
    if (commit) setStored('gathering_sensitivity', JSON.stringify(value));
  });
  sensitivityGrid();
  for (const [id, label] of Object.entries(audioCues)) $('sound-cue').add(new Option(label, id));
  const soundStatus = () => {
    const custom = audio.customCount();
    $('sound-status').textContent = custom ? `${custom} custom ${custom === 1 ? 'recording overrides' : 'recordings override'} the built-in Star Wars effects.` : 'Original Star Wars effects are ready. You can replace individual recordings here.';
    if (dialog.open) render();
  };
  audio.ready.then(soundStatus);
  $('sound-file').onchange = async () => {
    const file = $('sound-file').files[0], cue = $('sound-cue').value;
    if (!file) return;
    audio.unlock();
    try {
      await audio.install(cue, file);
      audio.cue(cue, .55);
      soundStatus();
    } catch (error) { $('sound-status').textContent = error.message; }
    finally { $('sound-file').value = ''; }
  };
  $('reduced').checked = reduce;
  $('reduced').onchange = () => { reduce = $('reduced').checked; setStored('gathering_reduced', reduce ? 'on' : 'off'); render(); };
  $('sound').onclick = () => {
    if (!audio.count()) { go('settings'); return; }
    audioOn = !audioOn; audio.enable(audioOn); audio.unlock();
    setStored('gathering_sound', audioOn ? 'on' : 'off');
    audio.hum(saber().active && !state.display && motionModes.includes(mode), 0, pitch()); render();
  };

  const fighters = [0, 1].map(slot => {
    const card = element('article', 'gathering-duelist');
    const name = element('strong'), status = element('span'), points = element('b');
    card.append(name, points, status);
    $('duel-players').append(card);
    return { card, name, status, points };
  });

  function arenaStatus() {
    const arena = session?.snapshot.arena;
    const countdown = arena?.countdown != null;
    $('duel-board').hidden = !arena;
    $('duel-lobby').hidden = Boolean(arena);
    $('duel-meters').hidden = !arena?.playing;
    $('duel-combat').hidden = !arena?.playing;
    $('duel-exit').hidden = !arena;
    $('ready').hidden = !arena || arena.playing || countdown || arena.winner !== null;
    $('ready').disabled = Boolean(arena?.ready[state.slot]);
    $('ready').textContent = arena?.ready[state.slot] ? 'Ready' : 'Ready up';
    $('rematch').hidden = !arena || arena.winner === null;
    $('create').disabled = Boolean(joining || arena);
    $('invite').disabled = Boolean(joining);
    if (!arena) {
      $('duel-status').textContent = session ? 'Host or enter your opponent’s room code.' : 'Connect both phones to the same tree.';
      return;
    }
    $('duel-mode').textContent = duelModes[arena.mode];
    $('copy-room').textContent = arena.code;
    $('stamina').value = arena.stamina[state.slot];
    $('force-energy').value = arena.energy[state.slot];
    $('duel-force').disabled = arena.energy[state.slot] < .36;
    const scored = arena.mode !== 'free' && (arena.playing || arena.winner !== null);
    fighters.forEach(({ card, name, status, points }, slot) => {
      const occupied = session.snapshot.occupied[slot];
      const hue = '#' + (arena.sabers[slot] === 'black' ? 'bbc5e8' : crystals[arena.sabers[slot]][1]);
      card.style.setProperty('--duelist-hue', hue);
      name.textContent = occupied ? arena.names[slot] : `Player ${slot + 1}`;
      points.textContent = scored ? arena.score[slot] : '–';
      status.textContent = (state.slot === slot ? 'You · ' : '') + (occupied ? arena.playing ? crystals[arena.sabers[slot]][0] : arena.ready[slot] ? 'Ready' : 'Connected' : 'Waiting');
    });
    let status = 'Share the room code with your opponent.';
    if (arena.winner !== null) status = arena.winner < 0 ? 'Round drawn' : arena.names[arena.winner] + ' wins';
    else if (countdown) status = 'Ignition in ' + Math.max(1, Math.ceil(arena.countdown));
    else if (arena.playing) status = arena.seconds == null ? 'Duel in progress' : Math.ceil(arena.seconds) + ' seconds left';
    else if (session.snapshot.occupied.every(Boolean)) status = 'Both players must ready up.';
    if ($('duel-status').textContent !== status) $('duel-status').textContent = status;
  }

  $('create').onclick = async () => {
    leaveEditing();
    if (!session) { requestedSlot = 0; room = ''; }
    if (!session && !(await joinTree())) return;
    send({ command: 'duel_create', mode: $('round-mode').value, name: $('player').value });
  };
  $('invite').onclick = async () => {
    leaveEditing();
    room = $('room').value.trim().toUpperCase();
    if (!/^[A-Z2-9]{4}$/.test(room)) { feedback('Enter the four-character room code.'); return; }
    requestedSlot = 1;
    if (session || joining) releaseTree('', false);
    await joinTree();
  };
  $('ready').onclick = () => send({ command: 'duel_ready' });
  $('rematch').onclick = () => send({ command: 'duel_rematch' });
  $('duel-force').onclick = () => trigger('push');
  $('copy-room').onclick = async () => {
    const code = session?.snapshot.arena?.code;
    if (!code) return;
    try { await navigator.clipboard.writeText(code); feedback(`Room code ${code} copied.`); }
    catch { feedback(`Room code ${code}`); }
  };
  $('duel-exit').onclick = leaveDuel;

  function leaveDuel() {
    if (!session?.snapshot.arena) return;
    if (state.slot === 0) send({ command: 'duel_leave' });
    else {
      wantedLive = false;
      releaseTree('Duel left. Your saber is ready in preview.', false);
      state.sabers[0] = saber(); state.slot = requestedSlot = 0; room = '';
      state.duel = false;
      render(); redraw();
    }
  }

  function receive(snapshot) {
    session.snapshot = snapshot;
    state.duel = snapshot.duel;
    if (snapshot.notice?.id && snapshot.notice.id !== notice) {
      notice = snapshot.notice.id;
      const kind = snapshot.notice.kind;
      if (['clash', 'victory', 'hit', 'countdown'].includes(kind)) { audio.cue(kind === 'countdown' ? 'crystal' : kind, .8, pitch()); vibrate([18, 22, 27]); }
      if (kind === 'round') {
        saber().active = true; saber().changed = now(); saber().ceremony = false;
        audio.cue('ignite', .67); audio.hum(true, 0, pitch());
      }
      if (kind === 'opponent_left' && mode === 'duel') feedback('Opponent disconnected. Waiting in the lobby.');
    }
    render();
  }

  function retry() {
    clearTimeout(reconnectTimer);
    if (dialog.open && wantedLive) reconnectTimer = setTimeout(() => { if (!document.hidden) joinTree(); }, 3200);
  }

  function linkError(error) {
    if (error.status === 409) network('Station or room unavailable. Verify the code or try the other station.');
    else if (error.status === 401) network('Sign in to the tree again from the controller.');
    else if (error.status === 404) network('The selected tree needs the workshop update.');
    else { network('Tree link interrupted. Preview is running while the workshop reconnects.'); retry(); }
  }

  async function joinTree() {
    if (session) return true;
    if (joining) return false;
    const connection = tree();
    if (!connection) { network('Preview · sign in to a tree from the controller to play on real LEDs.'); return false; }
    wantedLive = true;
    const generation = ++linkGeneration;
    const initial = { slot: requestedSlot, token: sessionToken };
    const startConfig = config();
    joining = Promise.resolve(releasing).then(() => generation === linkGeneration && dialog.open
      ? connection.command({ ...initial, command: 'join', config: startConfig, room, name: $('player').value }) : null);
    render(); network('Connecting to ' + connection.name + '…');
    try {
      const snapshot = await joining;
      if (!snapshot) return false;
      const payload = { ...initial, epoch: snapshot.epoch };
      if (generation !== linkGeneration || !dialog.open) {
        connection.command({ ...payload, command: 'leave' }).catch(() => {}); return false;
      }
      state.slot = initial.slot;
      if (initial.slot === 1) state.sabers[1].config = startConfig;
      session = { connection, payload, snapshot, live: false };
      connection.playing();
      receive(snapshot);
      if (mode !== 'entrance') send({ command: config().crystal === crystal && mode === 'crystal' ? 'crystal' : 'config', config: config() });
      if (saber().active && !snapshot.active[state.slot]) send({ command: 'ignite' });
      if (state.display) send({ command: 'display', display: state.display });
      network(connection.name + ' · workshop connected');
      loadCollection(connection);
      poll(generation);
      let lastSync = -Infinity;
      heartbeat = setInterval(() => {
        if (!document.hidden && (session?.snapshot.arena || now() - lastSync > 1)) {
          lastSync = now(); send({ command: 'sync' });
        }
      }, 370);
      return true;
    } catch (error) {
      if (generation === linkGeneration) linkError(error);
      return false;
    } finally {
      joining = undefined;
      if (dialog.open) render();
    }
  }

  function send(intent) {
    if (!session) return;
    const telemetry = ['sync', 'upright', 'orientation'];
    if (telemetry.includes(intent.command) && (sending || pending.length)) return;
    if (intent.action) {
      pending = pending.filter(item => !telemetry.includes(item.command));
      if (pending.filter(item => item.action).length >= 6) {
        setTimeout(() => acknowledge(intent.action, 'Tree link busy'), 0);
        return;
      }
    }
    const replace = ['crystal', 'config'].includes(intent.command) && pending.at(-1)?.command === intent.command;
    if (replace) pending.pop();
    pending.push({ ...intent, expires: intent.action ? now() + 2.25 : Infinity });
    flush();
  }

  async function flush() {
    if (!session || sending || !pending.length) return;
    const current = session;
    const { expires, ...intent } = pending.shift();
    if (expires < now()) { acknowledge(intent.action, 'Tree link timed out'); return flush(); }
    const request = current.connection.command({ ...current.payload, ...intent });
    sending = request;
    try {
      const snapshot = await request;
      if (current !== session) return;
      receive(snapshot);
      if (intent.action) {
        const receipt = snapshot.action;
        acknowledge(intent.action, receipt?.id === intent.action
          ? receipt.accepted ? current.connection.name + ' received' : receipt.reason
          : current.connection.name + ' link responded');
      }
      if (intent.command === 'display') feedback('Ambient display is running on the tree.');
    } catch (error) {
      if (current !== session) return;
      if (intent.action) acknowledge(intent.action, 'Tree did not receive action');
      if (error.status === 400) feedback('The controller could not apply that workshop action.');
      else {
        const closedDuel = error.status === 409 && state.slot === 1;
        releaseTree('', false);
        if (closedDuel) {
          state.sabers[0] = saber(); state.slot = requestedSlot = 0; room = ''; state.duel = false;
          network('Duel room closed. Join again with a new code.'); render(); redraw();
        } else if (error.status === 409) { network('Reconnecting to the workshop…'); retry(); }
        else linkError(error);
      }
    } finally {
      if (sending === request) sending = undefined;
      flush();
    }
  }

  async function poll(generation) {
    const current = session;
    if (!current || generation !== linkGeneration) return;
    if (!document.hidden && scopeModes.includes(mode) && !pending.some(item => item.action)) {
      try {
        const data = await current.connection.frame();
        if (current !== session) return;
        if (data?.length === current.connection.count * 3) {
          current.live = true; $('feed').textContent = 'Live tree'; view.setFrame(data);
        }
      } catch {
        if (current !== session) return;
        current.live = false; $('feed').textContent = 'Preview'; redraw();
      }
    }
    pollTimer = setTimeout(() => poll(generation), current.connection.name === 'Seattle' ? 200 : 115);
  }

  function releaseTree(message, finish = true) {
    const current = session;
    const inflight = sending;
    const queue = finish ? pending.filter(item => ['config', 'ignite', 'retract', 'display'].includes(item.command)) : [];
    session = sending = undefined;
    pending = [];
    linkGeneration++;
    clearInterval(heartbeat); clearTimeout(pollTimer); clearTimeout(reconnectTimer);
    if (current) {
      releasing = Promise.resolve(inflight).catch(() => {}).then(async () => {
        for (const { expires, ...intent } of queue) await current.connection.command({ ...current.payload, ...intent });
      }).catch(() => {}).then(() => current.connection.command({ ...current.payload, command: 'leave' })).catch(() => {});
    }
    $('feed').textContent = 'Preview';
    if (message) network(message);
    render(); redraw();
  }

  $('begin').onclick = () => { audio.unlock(); audio.ambient(true); audio.cue('journey'); go('crystal'); };
  $('join').onclick = () => {
    if (session) { wantedLive = false; releaseTree(state.display ? 'Tree left on ambient display.' : 'Tree released. Preview is running.'); }
    else joinTree();
  };
  $('back').onclick = () => { if (history.length) go(history.pop(), false); else go('entrance', false); };
  $('close').onclick = () => dialog.close('advent');
  for (const control of dialog.querySelectorAll('[data-step]')) control.onclick = () => go(control.dataset.step);
  for (const control of dialog.querySelectorAll('[data-go]')) control.onclick = () => { audio.unlock(); go(control.dataset.go); };
  dialog.addEventListener('keydown', event => {
    if (event.target.matches('input, select, button, summary') || event.repeat || !motionModes.includes(mode)) return;
    const binding = { ArrowLeft: ['horizontal', [-1, 0, 0]], ArrowRight: ['horizontal', [1, 0, 0]], ArrowUp: ['vertical', [0, 1, 0]],
      ArrowDown: ['vertical', [0, -1, 0]], KeyT: ['thrust', [0, 0, 1]], KeyB: ['block', [0, 0, 1]] }[event.code];
    if (event.code === 'Space') {
      event.preventDefault();
      if (mode === 'force') castForce();
      if (mode === 'wield') ignition(!saber().active);
    }
    if (binding) { event.preventDefault(); gesture({ kind: binding[0], vector: binding[1], direction: Math.sign(binding[1][0] || binding[1][1]) || 1 }); }
  });
  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) return;
    audio.ambient(!document.hidden && !motionModes.includes(mode) && !state.display);
    audio.hum(!document.hidden && saber().active && !state.display && motionModes.includes(mode), 0, pitch());
    if (!document.hidden) { if (session) send({ command: 'sync' }); else if (wantedLive) retry(); }
  });
  dialog.addEventListener('close', () => {
    wantedLive = false; cancelCeremony(false); clearTimeout(hold); clearTimeout(ritualTimer); clearTimeout(impactTimer);
    releaseTree(); stopMotion(); audio.hum(false); audio.ambient(false);
    view.setEffect({ script: 'stop' });
    if (dialog.returnValue === 'advent') leave();
  });
  window.addEventListener('pagehide', () => { if (dialog.open) dialog.close(); });
  selectForce('push', false);

  return () => {
    if (dialog.open) return;
    const { count, layout } = tree(true);
    view.setPixelCount(count);
    if (layout) view.setLayout(layout);
    state.scene = 'entrance'; state.display = null; state.slot = 0; state.duel = false; state.events = [];
    state.sabers = [newSaber(state.sabers[0].config), newSaber(state.sabers[1].config)];
    crystal = kyber.includes(config().crystal) ? config().crystal : 'blue'; family = config().family;
    history = []; reached = 0; requestedSlot = 0; sessionToken = ident(); wantedLive = true; room = ''; notice = undefined;
    inspect = .54; tilt = -.12;
    feedback(''); network(tree() ? 'Connecting workshop to the selected tree…' : 'Preview · sign in to use a physical tree.');
    dialog.returnValue = '';
    dialog.showModal();
    audio.unlock();
    go('entrance', false);
    view.setEffect(preview);
    if (tree()) joinTree();
  };
}
