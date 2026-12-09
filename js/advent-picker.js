import { christmasDate } from './advent.js';

const wrap = (index, size) => (index % size + size) % size;
const PORTRAIT_OFFSETS = [0, 24, 39, 43, 32, 9, 0];
const PORTRAIT_LEVELS = [81, 74, 56, 32, 13, 6, 3];
const PORTRAIT_SCALES = [1.18, .91, .76, .62, .51, .44, .39];

function between(stops, distance) {
  const index = Math.floor(distance);
  return stops[index] + (stops[index + 1] - stops[index]) * (distance - index);
}

function node(tag, style, text) {
  const item = document.createElement(tag);
  if (style) item.className = style;
  if (text) item.textContent = text;
  return item;
}

function button(style, text, label) {
  const control = node('button', style, text);
  control.type = 'button';
  if (label) control.setAttribute('aria-label', label);
  return control;
}

function arrowButton(style, text, label) {
  const arrow = button(style, '', label);
  const picture = node('img');
  picture.alt = '';
  arrow.append(picture, node('span', '', text));
  return arrow;
}

function sleeps(now) {
  const midnight = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((midnight(christmasDate(now)) - midnight(now)) / 86400000);
}

function ink(type, text = '') {
  const word = node('span', 'picker-ink', text);
  word.dataset.ink = type;
  return word;
}

function drawInk(face, word, text) {
  const copy = node('span', '', text);
  word.replaceChildren(copy);
  if (!face || [...text].some(letter => !face.glyphs[letter])) return;
  const letters = [...text].map(letter => face.glyphs[letter]);
  if (!letters.length) return;
  const canvas = node('canvas');
  const padding = 3;
  canvas.width = letters.reduce((sum, letter) => sum + letter[6], 0) + padding * 2;
  canvas.height = face.height + padding * 2;
  const ctx = canvas.getContext('2d');
  let horizontal = padding;
  for (const [x, y, width, height, left, top, advance] of letters) {
    if (width && height) ctx.drawImage(face.image, x, y, width, height, horizontal + left, top + padding, width, height);
    horizontal += advance;
  }
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = word.dataset.ink === 'chalk' ? '#fcf7ed' : '#291f1c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  canvas.setAttribute('aria-hidden', 'true');
  copy.className = 'picker-accessible';
  word.append(canvas);
}

function smoothLoop(clip) {
  const span = Math.min(Math.round(clip.sampleRate * .006), Math.floor(clip.length / 2));
  const last = clip.length - 1;
  for (let channel = 0; channel < clip.numberOfChannels; channel++) {
    const samples = clip.getChannelData(channel);
    const difference = (samples[last] - samples[0]) / 2;
    for (let i = 0; i < span; i++) {
      const adjust = difference * (.5 + .5 * Math.cos(Math.PI * i / span));
      samples[i] += adjust;
      samples[last - i] -= adjust;
    }
  }
  return clip;
}

export function makeAdventPicker({ play, fetchMedia, mediaUrl, leave }) {
  const dialog = node('dialog', 'advent-picker');
  dialog.id = 'advent-character-picker';
  const back = arrowButton('picker-back', '←', 'Back to effects');
  const sound = button('picker-sound', '');
  const soundInk = ink('paper', 'Sound on');
  sound.append(soundInk);
  const header = node('header', 'picker-bar');
  const title = node('h2', 'picker-title');
  title.id = 'private-advent-title';
  const titleInk = ink('paper');
  title.append(titleInk);
  dialog.setAttribute('aria-labelledby', title.id);
  header.append(back, title, sound);

  const notebook = node('div', 'picker-notebook');
  const notes = node('aside', 'picker-notes');
  const achievement = node('div', 'picker-achievement');
  const achievementPaper = node('img', 'picker-paper');
  const symbols = node('div', 'picker-symbols');
  const stamp = node('img', 'picker-star');
  const tree = node('img', 'picker-tree');
  stamp.alt = 'Star';
  tree.alt = 'Christmas tree';
  symbols.append(stamp, tree);
  achievement.append(achievementPaper, symbols);
  const calendar = node('div', 'picker-countdown');
  const countdownPaper = node('img', 'picker-paper');
  const countdownLabel = ink('paper', 'DAYS TILL XMAS');
  const countdownNumber = ink('paper');
  calendar.append(countdownPaper, countdownLabel, countdownNumber);
  notes.append(achievement, calendar);

  const sheet = node('section', 'picker-sheet');
  const sheetPaper = node('img', 'picker-paper');
  const backdrop = node('img', 'picker-backdrop');
  const rightNotes = node('aside', 'picker-notes picker-notes-right');
  const item = node('div', 'picker-item');
  const itemPaper = node('img', 'picker-paper');
  const itemLines = node('div', 'picker-item-lines');
  const firstInk = ink('paper');
  const secondInk = ink('paper');
  itemLines.append(firstInk, secondInk);
  item.append(itemPaper, itemLines);
  const mode = node('div', 'picker-mode');
  const modePaper = node('img', 'picker-paper');
  const variants = node('div', 'picker-variants');
  variants.setAttribute('role', 'group');
  variants.setAttribute('aria-label', 'Character roster');
  variants.tabIndex = -1;
  mode.append(modePaper, variants);
  rightNotes.append(item, mode);
  const name = node('h3', 'picker-name');
  const nameInk = ink('paper');
  name.setAttribute('aria-live', 'polite');
  name.append(nameInk);
  const wheel = node('div', 'picker-wheel');
  wheel.setAttribute('aria-label', 'Character wheel');
  const stats = node('img', 'picker-stats');
  stats.alt = 'In-game starting health, speed and damage ratings';
  const nameRow = node('div', 'picker-name-row');
  const arrows = [-1, 1].map(offset => {
    const arrow = offset < 0 ? arrowButton('picker-arrow', '←', 'Previous character') :
      arrowButton('picker-arrow', '→', 'Next character');
    arrow.onclick = () => choose(current + offset);
    return arrow;
  });
  nameRow.append(arrows[0], name, arrows[1]);
  const activate = button('picker-activate', '');
  activate.append(ink('paper', 'Light the tree'));
  sheet.append(sheetPaper, wheel, nameRow, stats, activate);
  notebook.append(notes, sheet, rightNotes);
  const splash = node('section', 'picker-splash');
  splash.setAttribute('aria-live', 'polite');
  const quote = node('p', 'picker-quote');
  const quoteInk = ink('chalk');
  const quoteArt = node('img', 'picker-quote-art');
  quote.append(quoteInk, quoteArt);
  splash.append(quote);
  splash.hidden = true;
  dialog.append(backdrop, header, notebook, splash);
  document.body.append(dialog);
  for (const paper of [sheetPaper, backdrop, achievementPaper, countdownPaper, itemPaper, modePaper]) paper.alt = '';

  let gift, face, roster = [], portraits = [], group = 0, current = 0;
  let media, audioContext, mainTrack, moveTrack, muted = false, selecting = false;
  let turn = 0, session = 0, gesture, ignoreClick = false;
  let quoteTimer, finishTimer, lastSplash;

  function text(word, value) {
    drawInk(face, word, value);
  }

  function asset(file) {
    if (!media.assets.has(file)) {
      const request = media;
      const pending = fetchMedia(file, gift).then(response => {
        if (!response.ok) throw new Error('Character art unavailable');
        return response.blob();
      }).catch(error => {
        request.assets.delete(file);
        throw error;
      });
      request.assets.set(file, pending);
    }
    return media.assets.get(file);
  }

  function image(file) {
    const direct = mediaUrl?.(gift, file);
    if (direct) return Promise.resolve(direct);
    const request = media;
    if (!request.images.has(file)) {
      request.images.set(file, asset(file).then(blob => {
        if (request !== media) return '';
        const url = URL.createObjectURL(blob);
        request.urls.add(url);
        return url;
      }).catch(error => { request.images.delete(file); throw error; }));
    }
    return request.images.get(file);
  }

  function paint(target, file) {
    if (!file) {
      target.removeAttribute('src');
      delete target.dataset.article;
      return;
    }
    const epoch = session;
    target.dataset.article = file;
    image(file).then(url => {
      if (session === epoch && url && target.dataset.article === file) target.src = url;
    }).catch(() => {});
  }

  async function typeface() {
    if (!gift.font) return;
    const epoch = session;
    try {
      const [raw, url] = await Promise.all([asset(gift.font.metrics), image(gift.font.image)]);
      if (!url || epoch !== session) return;
      const picture = new Image();
      picture.src = url;
      await picture.decode();
      const metrics = JSON.parse(await raw.text());
      if (epoch !== session) return;
      face = { ...metrics, image: picture };
      for (const word of dialog.querySelectorAll('[data-ink]')) text(word, word.textContent);
    } catch {}
  }

  function audioReady() {
    try {
      const Device = window.AudioContext || window.webkitAudioContext;
      audioContext ||= new Device();
      audioContext.resume().catch(() => {});
    } catch {}
  }

  function buffer(file) {
    if (!media.audio.has(file)) {
      const request = media;
      const menu = file === gift.menu;
      const pending = asset(file).then(blob => blob.arrayBuffer()).then(bytes => audioContext.decodeAudioData(bytes))
        .then(clip => menu ? smoothLoop(clip) : clip)
        .catch(error => { request.audio.delete(file); throw error; });
      request.audio.set(file, pending);
    }
    return media.audio.get(file);
  }

  function stop() {
    mainTrack?.stop();
    moveTrack?.stop();
    mainTrack = moveTrack = undefined;
  }

  async function soundFor(file, channel, isCurrent, loop = false) {
    if (muted || !file || !audioContext) return 0;
    try {
      const clip = await buffer(file);
      if (!isCurrent() || muted || !dialog.open) return 0;
      if (channel === 'move') moveTrack?.stop();
      else mainTrack?.stop();
      const source = audioContext.createBufferSource();
      const volume = audioContext.createGain();
      source.buffer = clip;
      source.loop = loop;
      if (loop) source.loopEnd = clip.duration;
      volume.gain.value = loop ? .42 : channel === 'move' ? .49 : .77;
      source.connect(volume);
      volume.connect(audioContext.destination);
      source.start();
      if (channel === 'move') moveTrack = source;
      else mainTrack = source;
      source.onended = () => {
        source.disconnect();
        volume.disconnect();
        if (moveTrack === source) moveTrack = undefined;
        if (mainTrack === source) mainTrack = undefined;
      };
      return clip.duration;
    } catch { return 0; }
  }

  function loopMenu() {
    const epoch = session;
    soundFor(gift.menu, 'main', () => epoch === session && !selecting, true);
  }

  function switchSound(offset) {
    const epoch = session, revision = ++turn;
    const file = offset === 0 ? gift.rosterSounds?.[group] : gift.switchSounds?.[offset < 0 ? 0 : 1];
    soundFor(file, 'move', () => epoch === session && revision === turn && !selecting);
  }

  function buildWheel() {
    roster = gift.characters.filter(entry => entry.group === group);
    portraits = roster.map((entry, position) => {
      const target = button('picker-character', '', entry.name);
      const artwork = node('img');
      artwork.alt = '';
      paint(artwork, entry.portrait);
      target.append(artwork);
      target.onclick = event => {
        if (ignoreClick && (event.detail || event.pointerType)) return;
        if (position === current) select();
        else {
          choose(position);
          target.focus({ preventScroll: true });
        }
      };
      return target;
    });
    wheel.replaceChildren(...portraits);
    for (const [index, variant] of [...variants.children].entries()) {
      variant.setAttribute('aria-pressed', String(group === index));
    }
    drawWheel();
  }

  function positionWheel(position) {
    const half = Math.floor(portraits.length / 2);
    const nearest = Math.round(position);
    for (const [index, portrait] of portraits.entries()) {
      const neighbor = wrap(index - nearest + half, portraits.length) - half;
      const offset = neighbor + nearest - position;
      const away = Math.abs(offset);
      portrait.hidden = Math.abs(neighbor) > 5;
      if (portrait.hidden) continue;
      portrait.style.setProperty('--around-x', (50 + Math.sign(offset) * between(PORTRAIT_OFFSETS, away)) + '%');
      portrait.style.setProperty('--around-y', between(PORTRAIT_LEVELS, away) + '%');
      portrait.style.setProperty('--around-size', between(PORTRAIT_SCALES, away));
      portrait.style.setProperty('--around-opacity', String(1 - away * .102));
      portrait.style.zIndex = String(20 - Math.round(away * 2));
    }
  }

  function drawWheel() {
    positionWheel(current);
    for (const [index, portrait] of portraits.entries()) {
      portrait.tabIndex = index === current ? 0 : -1;
      portrait.setAttribute('aria-pressed', String(index === current));
    }
    const entry = roster[current];
    text(nameInk, entry.name);
    const parts = (entry.item || entry.effectName).split(' ');
    const split = parts.findIndex((_, index) => parts.slice(0, index + 1).join(' ').length > 14);
    const lineBreak = split > 0 ? split : parts.length;
    text(firstInk, parts.slice(0, lineBreak).join(' ').toUpperCase());
    text(secondInk, parts.slice(lineBreak).join(' ').toUpperCase());
    secondInk.hidden = lineBreak === parts.length;
    if (stats.dataset.article !== entry.stats) stats.removeAttribute('src');
    paint(stats, entry.stats);
    for (const relative of [-1, 1]) {
      const nextStats = roster[wrap(current + relative, roster.length)].stats;
      if (nextStats) image(nextStats).catch(() => {});
    }
    paint(sheetPaper, gift.papers?.sheet?.[group]);
    paint(achievementPaper, gift.papers?.achievement?.[group]);
  }

  function choose(position) {
    if (selecting) return;
    const next = wrap(position, roster.length);
    if (next === current) return;
    const half = Math.floor(roster.length / 2);
    const offset = wrap(next - current + half, roster.length) - half;
    current = next;
    drawWheel();
    switchSound(offset);
  }

  function changeRoster(index) {
    if (selecting || index === group) return;
    resetDrag();
    group = index;
    current = 0;
    buildWheel();
    switchSound(0);
  }

  function clear() {
    session++;
    clearTimeout(quoteTimer);
    clearTimeout(finishTimer);
    stop();
    if (media) for (const url of media.urls) URL.revokeObjectURL(url);
    media = undefined;
    face = undefined;
    resetDrag();
    selecting = false;
    dialog.classList.remove('picker-playing');
    if (dialog.open) dialog.close();
  }

  function exit() {
    clear();
    leave();
  }

  async function select() {
    if (selecting || !dialog.open) return;
    selecting = true;
    resetDrag();
    audioReady();
    stop();
    const entry = roster[current];
    const epoch = session;
    const splashes = gift.splashSymbols?.length && Math.random() < .25 ? gift.splashSymbols : gift.splashArt || gift.splash;
    const lines = splashes?.length ? splashes : [entry.tagline];
    const available = lines.filter(line => (line.text || line) !== lastSplash);
    const picks = available.length ? available : lines;
    const line = picks[Math.floor(Math.random() * picks.length)];
    lastSplash = line.text || line;
    notebook.hidden = true;
    splash.hidden = false;
    dialog.classList.add('picker-playing');
    paint(quoteArt, line.image);
    quoteArt.alt = line.image ? lastSplash : '';
    quoteInk.hidden = Boolean(line.image);
    if (!line.image) text(quoteInk, lastSplash);
    const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (motion) {
      for (const animation of quote.getAnimations()) animation.cancel();
      quote.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 680, fill: 'forwards' });
    }
    back.focus();
    const isCurrent = () => epoch === session && selecting;
    const finish = () => { if (isCurrent()) exit(); };
    finishTimer = setTimeout(finish, 8500);
    play({ script: entry.script, name: entry.effectName, colors: entry.colors, requiresUpdatedPi: true });
    const duration = await soundFor(entry.jingle || gift.jingle, 'main', isCurrent);
    if (!isCurrent()) return;
    clearTimeout(finishTimer);
    const length = Math.max(3800, duration * 1000 + 120);
    if (motion) quoteTimer = setTimeout(() => {
      if (isCurrent()) quote.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 760, fill: 'forwards' });
    }, length - 760);
    finishTimer = setTimeout(finish, length);
  }

  function resetDrag() {
    gesture = undefined;
    wheel.classList.remove('picker-dragging');
  }

  function cancelDrag(event) {
    if (gesture?.id !== event.pointerId) return;
    resetDrag();
    positionWheel(current);
  }

  back.onclick = exit;
  activate.onclick = select;
  sound.onclick = () => {
    muted = !muted;
    text(soundInk, muted ? 'Sound off' : 'Sound on');
    audioReady();
    if (muted) stop();
    else if (!selecting) loopMenu();
  };
  dialog.addEventListener('cancel', event => { event.preventDefault(); exit(); });
  dialog.addEventListener('keydown', event => {
    if (selecting) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      choose(current + (event.key === 'ArrowLeft' ? -1 : 1));
      portraits[current].focus({ preventScroll: true });
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      changeRoster(wrap(group + (event.key === 'ArrowUp' ? -1 : 1), gift.groups.length));
      variants.focus({ preventScroll: true });
    }
  });
  wheel.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    ignoreClick = false;
    gesture = {
      id: event.pointerId,
      selection: current,
      x: event.clientX,
      y: event.clientY,
      started: event.timeStamp,
      step: Math.max(36, Math.min(108, wheel.clientWidth * .18)),
      dragging: false,
    };
  });
  wheel.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    const horizontal = gesture.x - event.clientX;
    if (!gesture.dragging) {
      const vertical = Math.abs(event.clientY - gesture.y);
      if (vertical > 8 && vertical > Math.abs(horizontal)) {
        ignoreClick = true;
        resetDrag();
        return;
      }
      if (Math.abs(horizontal) < 8) return;
      gesture.dragging = ignoreClick = true;
      wheel.classList.add('picker-dragging');
      wheel.setPointerCapture(event.pointerId);
    }
    positionWheel(gesture.selection + horizontal / gesture.step);
  });
  wheel.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    const { dragging, selection, x, started, step } = gesture;
    resetDrag();
    if (!dragging) return;
    const distance = x - event.clientX;
    const steps = Math.sign(distance) * Math.round(Math.abs(distance) / step);
    const flick = event.timeStamp - started <= 290 && Math.abs(distance) >= 18;
    const next = selection + (steps || (flick ? Math.sign(distance) : 0));
    if (wrap(next, roster.length) === current) positionWheel(current);
    else choose(next);
  });
  wheel.addEventListener('lostpointercapture', event => {
    // Touch initially captures on the pressed portrait. Ignore its release when capture moves to the wheel.
    if (event.target === wheel) cancelDrag(event);
  });
  wheel.addEventListener('pointercancel', cancelDrag);

  return {
    open(data) {
      if (dialog.open) return;
      gift = data;
      media = { assets: new Map(), images: new Map(), audio: new Map(), urls: new Set() };
      group = current = 0;
      text(titleInk, gift.name);
      text(countdownLabel, 'DAYS TILL XMAS');
      text(countdownNumber, String(sleeps(new Date())));
      paint(stamp, gift.stamps?.star);
      paint(tree, gift.stamps?.tree);
      paint(backdrop, gift.papers?.backdrop);
      paint(countdownPaper, gift.papers?.countdown);
      paint(itemPaper, gift.papers?.item);
      paint(modePaper, gift.papers?.mode);
      paint(back.firstChild, gift.arrows?.[0]);
      arrows.forEach((arrow, index) => paint(arrow.firstChild, gift.arrows?.[index]));
      achievement.hidden = !gift.stamps;
      variants.replaceChildren(...gift.groups.map((label, index) => {
        const tab = button('picker-variant', '');
        tab.append(ink('paper', label));
        tab.onclick = () => changeRoster(index);
        return tab;
      }));
      splash.hidden = true;
      notebook.hidden = false;
      audioReady();
      dialog.showModal();
      buildWheel();
      typeface();
      loopMenu();
      const firstSplash = gift.splashArt?.find(line => line.image)?.image;
      if (firstSplash) image(firstSplash).then(url => { if (url) { const artwork = new Image(); artwork.src = url; } }).catch(() => {});
      if (audioContext) {
        const sounds = new Set([...gift.characters.map(entry => entry.jingle || gift.jingle),
          ...(gift.switchSounds || []), ...(gift.rosterSounds || [])]);
        for (const file of sounds) buffer(file).catch(() => {});
      }
      activate.focus({ preventScroll: true });
    },
    close: clear,
  };
}
