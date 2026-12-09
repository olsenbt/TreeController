import { christmasDate } from './advent.js';

const TAU = Math.PI * 2;
const wrap = (index, size) => (index % size + size) % size;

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

export function makeAdventPicker({ play, fetchMedia, leave }) {
  const dialog = node('dialog', 'advent-picker');
  dialog.id = 'private-advent';
  const back = button('picker-back', '←', 'Back to effects');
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
  const symbols = node('div', 'picker-symbols');
  const stamp = node('img', 'picker-star');
  const tree = node('img', 'picker-tree');
  stamp.alt = 'Star';
  tree.alt = 'Christmas tree';
  symbols.append(stamp, tree);
  achievement.append(symbols);
  const calendar = node('div', 'picker-countdown');
  const countdownLabel = ink('paper', 'DAYS TILL XMAS');
  const countdownNumber = ink('paper');
  calendar.append(countdownLabel, countdownNumber);
  notes.append(achievement, calendar);

  const sheet = node('main', 'picker-sheet');
  const variants = node('div', 'picker-variants');
  variants.setAttribute('aria-label', 'Character roster');
  const name = node('h3', 'picker-name');
  const nameInk = ink('paper');
  name.setAttribute('aria-live', 'polite');
  name.append(nameInk);
  const wheel = node('div', 'picker-wheel');
  wheel.setAttribute('aria-label', 'Character wheel');
  const detail = node('p', 'picker-detail');
  const detailInk = ink('paper');
  detail.append(detailInk);
  const activate = button('picker-activate', '');
  activate.append(ink('paper', 'Select'));
  sheet.append(variants, wheel, name, detail, activate);
  notebook.append(notes, sheet);
  const splash = node('section', 'picker-splash');
  splash.setAttribute('aria-live', 'polite');
  const quote = node('p', 'picker-quote');
  const quoteInk = ink('chalk');
  quote.append(quoteInk);
  splash.append(quote);
  splash.hidden = true;
  dialog.append(header, notebook, splash);
  document.body.append(dialog);

  let gift, face, roster = [], portraits = [], group = 0, current = 0;
  let media, audioContext, mainTrack, moveTrack, muted = false, selecting = false;
  let turn = 0, session = 0, gesture, ignoreClick = false;
  let quoteTimer, finishTimer;

  function text(word, value) {
    drawInk(face, word, value);
  }

  function asset(file) {
    if (!media.assets.has(file)) {
      const request = media;
      const pending = fetchMedia(file).then(response => response.blob()).catch(error => {
        request.assets.delete(file);
        throw error;
      });
      request.assets.set(file, pending);
    }
    return media.assets.get(file);
  }

  function image(file) {
    const request = media;
    if (!request.images.has(file)) {
      request.images.set(file, asset(file).then(blob => {
        if (request !== media) return '';
        const url = URL.createObjectURL(blob);
        request.urls.add(url);
        return url;
      }));
    }
    return request.images.get(file);
  }

  function paint(target, file) {
    target.removeAttribute('src');
    if (!file) return;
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

  function switchSound() {
    const epoch = session, revision = ++turn;
    soundFor(gift.switchSounds?.[group], 'move', () => epoch === session && revision === turn && !selecting);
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
        if (ignoreClick && event.detail) return;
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

  function drawWheel() {
    for (const [index, portrait] of portraits.entries()) {
      const angle = (index - current) * TAU / portraits.length;
      const depth = (1 + Math.cos(angle)) / 2;
      portrait.style.setProperty('--around-x', (50 + 42 * Math.sin(angle)) + '%');
      portrait.style.setProperty('--around-y', (50 + 39 * Math.cos(angle)) + '%');
      portrait.style.setProperty('--around-size', String(.63 + .36 * depth));
      portrait.style.setProperty('--around-opacity', String(.55 + .45 * depth));
      portrait.style.zIndex = String(1 + Math.round(depth * 20));
      portrait.tabIndex = index === current ? 0 : -1;
      portrait.setAttribute('aria-pressed', String(index === current));
    }
    const entry = roster[current];
    text(nameInk, entry.name);
    text(detailInk, entry.effectName);
  }

  function choose(position) {
    if (selecting) return;
    const next = wrap(position, roster.length);
    if (next === current) return;
    current = next;
    drawWheel();
    switchSound();
  }

  function clear() {
    session++;
    clearTimeout(quoteTimer);
    clearTimeout(finishTimer);
    stop();
    if (media) for (const url of media.urls) URL.revokeObjectURL(url);
    media = undefined;
    face = undefined;
    gesture = undefined;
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
    audioReady();
    stop();
    const entry = roster[current];
    const epoch = session;
    const lines = gift.splash?.length ? gift.splash : [entry.tagline];
    const show = line => text(quoteInk, line);
    notebook.hidden = true;
    splash.hidden = false;
    dialog.classList.add('picker-playing');
    show(lines[0]);
    back.focus();
    const isCurrent = () => epoch === session && selecting;
    const finish = () => { if (isCurrent()) exit(); };
    if (lines.length > 1) {
      quoteTimer = setTimeout(() => { if (isCurrent()) show(lines[1]); }, 1900);
    }
    finishTimer = setTimeout(finish, 8500);
    play({ script: entry.script, name: entry.effectName, colors: entry.colors, requiresUpdatedPi: true });
    const duration = await soundFor(entry.jingle || gift.jingle, 'main', isCurrent);
    if (!isCurrent()) return;
    clearTimeout(finishTimer);
    finishTimer = setTimeout(finish, Math.max(3800, duration * 1000 + 120));
  }

  function wheelAngle(event) {
    const rect = wheel.getBoundingClientRect();
    return Math.atan2((event.clientX - rect.left) / rect.width - .5, (event.clientY - rect.top) / rect.height - .5);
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
    if (selecting || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    choose(current + (event.key === 'ArrowLeft' ? -1 : 1));
    portraits[current].focus({ preventScroll: true });
  });
  wheel.addEventListener('pointerdown', event => {
    ignoreClick = false;
    gesture = { id: event.pointerId, selection: current, angle: wheelAngle(event), x: event.clientX, y: event.clientY };
  });
  wheel.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    if (!ignoreClick && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 13) return;
    ignoreClick = true;
    wheel.setPointerCapture(event.pointerId);
    const distance = wheelAngle(event) - gesture.angle;
    choose(gesture.selection - Math.round(distance * roster.length / TAU));
  });
  wheel.addEventListener('lostpointercapture', () => { gesture = undefined; });
  wheel.addEventListener('pointerup', () => { gesture = undefined; });
  wheel.addEventListener('pointercancel', () => { gesture = undefined; });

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
      achievement.hidden = !gift.stamps;
      variants.replaceChildren(...gift.groups.map((label, index) => {
        const tab = button('picker-variant', '');
        tab.append(ink('paper', label));
        tab.onclick = () => {
          if (index === group) return;
          group = index;
          current = 0;
          buildWheel();
          switchSound();
        };
        return tab;
      }));
      splash.hidden = true;
      notebook.hidden = false;
      audioReady();
      dialog.showModal();
      buildWheel();
      typeface();
      loopMenu();
      if (audioContext) {
        const sounds = new Set([...gift.characters.map(entry => entry.jingle || gift.jingle), ...(gift.switchSounds || [])]);
        for (const file of sounds) buffer(file).catch(() => {});
      }
      portraits[0].focus({ preventScroll: true });
    },
    close: clear,
  };
}
