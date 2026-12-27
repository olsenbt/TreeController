import { watches, signals, secrets } from './omni-catalog.js';
import { initTreePreview } from './tree-preview.js';
import { watchAudio } from './ultimate-audio.js';
import { getStored, setStored } from './storage.js';

const art = entry => './assets/ultimatrix/atlas/' + entry.id + '.png';
const codes = { gwen: 'gwen', anodite: 'gwen', '11': 'kevin', kevin: 'kevin', '10000': 'ben_10000', 'ben10000': 'ben_10000' };
const glyphs = { gwen: '✧', kevin: '11', ben_10000: '10K' };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const vault = ['Vault', 'Plumbers', 'Classified', 'ff6bba'];
const normalize = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function makeUltimatrix(dialog, play, layout, mediaAccess) {
  const el = name => dialog.querySelector('#ux-' + name);
  const audio = watchAudio(mediaAccess);
  const preview = initTreePreview(el('tree'), { dark: true, rotate: true });
  const known = new Set((getStored('ultimatrix-secrets') || '').split(',').filter(Boolean));
  const discovered = () => secrets.filter(item => known.has(item.id));
  let selected = signals.find(item => item.id === 'clockwork');
  let mode, timer, token = 0, angle = 0, touch, swiped = 0, taps = 0;
  const movie = el('film');
  let request, movieUrl;
  const memory = new Map();
  const group = id => id === 'Vault' ? discovered() : signals.filter(item => item.watch === id);
  const tabs = () => discovered().length ? [...watches, vault] : watches;

  function soundLabel() {
    el('sound').setAttribute('aria-pressed', String(!audio.muted));
    el('sound').setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute sound');
    movie.muted = audio.muted;
    el('voice').disabled = audio.muted;
  }

  function screen(next) {
    mode = next;
    el('skip-load').hidden = true;
    dialog.dataset.mode = mode;
    el('database').hidden = mode !== 'grid';
    el('watch').hidden = mode === 'grid' || mode === 'result' || mode === 'film';
    el('cinema').hidden = mode !== 'film';
    el('reveal').hidden = mode !== 'result';
    el('home').setAttribute('aria-pressed', mode !== 'grid');
    el('grid').setAttribute('aria-pressed', mode === 'grid');
    el('dial').disabled = mode === 'charge';
    dialog.scrollTop = 0;
  }

  function watchTabs() {
    el('watches').replaceChildren(...tabs().map(([id, title, , color]) => {
      const control = document.createElement('button');
      control.dataset.watch = id;
      control.style.setProperty('--tone', '#' + color);
      control.append(document.createElement('i'), title);
      control.onclick = () => {
        audio.step(1);
        select(memory.get(id) || group(id)[0]);
      };
      return control;
    }));
  }

  function releaseMovie(keep = false) {
    request?.abort();
    request = null;
    movie.pause();
    if (movieUrl) {
      movie.removeAttribute('src');
      movie.load();
      if (!keep) {
        URL.revokeObjectURL(movieUrl);
        movieUrl = null;
      }
    }
    if (mode === 'film' && dialog.open && !document.hidden) audio.start();
  }

  function cancel() {
    releaseMovie();
    token++;
    clearTimeout(timer);
    audio.cancel();
  }

  function select(entry, direction = 0) {
    cancel();
    selected = entry;
    memory.set(entry.watch, entry);
    const [, , model, tone] = tabs().find(([id]) => entry.watch === id);
    const list = group(entry.watch);
    const number = list.indexOf(entry) + 1;
    dialog.dataset.model = entry.watch;
    dialog.style.setProperty('--tone', '#' + tone);
    dialog.style.setProperty('--alien', '#' + entry.effect.colors[1]);
    for (const tab of el('watches').children) tab.setAttribute('aria-pressed', entry.watch === tab.dataset.watch);
    angle += 30 * direction;
    dialog.style.setProperty('--turn', angle + 'deg');
    if (direction) audio.step(direction);
    const coded = entry.watch === 'Vault';
    el('glyph').textContent = glyphs[entry.id] || '';
    el('shadow').hidden = coded;
    if (!coded) el('shadow').src = art(entry);
    el('name').textContent = entry.name;
    el('dial').setAttribute('aria-label', 'Transform into ' + entry.name);
    el('number').textContent = model + '  /  ' + String(number).padStart(2, '0') + ' — ' + list.length;
    el('guide').textContent = entry.id === 'alien_x' ? 'Serena and Bellicus await your decision.' :
      list.length === 1 ? 'Press the dial to activate' : 'Swipe to select · Press the dial to transform';
    dialog.querySelector('.ux-swatches').replaceChildren(...entry.effect.colors.slice(0, 2).map(color => {
      const chip = document.createElement('span');
      chip.style.background = '#' + color;
      return chip;
    }));
    audio.warm(entry.voice);
    screen('dial');
  }

  function rotate(direction) {
    if (mode !== 'dial') return;
    const list = group(selected.watch);
    select(list[(list.indexOf(selected) + direction + list.length) % list.length], direction);
  }

  function search() {
    const query = normalize(el('query').value);
    const secret = Object.hasOwn(codes, query) ? codes[query] : null;
    if (secret && !known.has(secret)) {
      known.add(secret);
      setStored('ultimatrix-secrets', [...known].join(','));
      audio.step(1);
      watchTabs();
    }
    const container = el('groups');
    container.replaceChildren();
    let count = 0;
    for (const [id, title, model, color] of tabs()) {
      const list = group(id).filter(item => secret ? item.id === secret :
        normalize(item.name).includes(query) || normalize(title).includes(query) || normalize(model).includes(query));
      if (!list.length) continue;
      count += list.length;
      const groupTitle = document.createElement('h4');
      groupTitle.textContent = title + '  /  ' + list.length;
      const grid = document.createElement('div');
      grid.className = 'ux-cards';
      grid.style.setProperty('--tone', '#' + color);
      for (const item of list) {
        const card = document.createElement('button');
        if (id !== 'Vault') {
          const image = new Image();
          image.alt = '';
          image.loading = 'lazy';
          image.src = art(item);
          card.append(image);
        } else card.append(glyphs[item.id]);
        const label = document.createElement('span');
        label.textContent = item.name;
        card.append(label);
        card.onclick = () => {
          select(item, 1);
          el('dial').focus({ preventScroll: true });
        };
        grid.append(card);
      }
      container.append(groupTitle, grid);
    }
    el('count').textContent = count + ' signals';
    const hint = document.createElement('p');
    hint.textContent = count ? 'Plumber records · Try a cousin, an accomplice or a future team leader.' :
      'No DNA match. Try a name, a watch or a Plumber code.';
    container.append(hint);
    el('database').scrollTop = 0;
  }

  function reveal() {
    clearTimeout(timer);
    releaseMovie(!movie.error);
    screen('result');
    preview.setEffect(selected.effect);
    preview.resetView();
    el('again').focus({ preventScroll: true });
  }

  function fallback() {
    el('detail').textContent = selected.effect.detail + ' · Clip unavailable';
    el('footage').hidden = false;
    reveal();
    audio.voice(selected.voice, 0, selected.line);
  }

  async function showMovie() {
    if (!movieUrl) return fallback();
    audio.close();
    screen('film');
    movie.src = movieUrl;
    el('skip').focus({ preventScroll: true });
    el('pause').textContent = 'Play';
    timer = setTimeout(fallback, 8000);
    try {
      if (document.hidden) { clearTimeout(timer); return; }
      await movie.play();
    } catch (error) {
      // Mobile browsers may require a second, direct gesture to start sound.
      if (mode !== 'film') return;
      clearTimeout(timer);
      if (error.name !== 'NotAllowedError') fallback();
    }
  }

  function loadMovie(entry, fetchMovie) {
    const active = request = new AbortController();
    return fetchMovie(entry.film + '.mp4', active.signal).then(blob => {
      if (request === active) movieUrl = URL.createObjectURL(blob);
    }).catch(() => { /* Use the LED preview and available voice instead. */ });
  }

  movie.onplaying = () => {
    if (mode !== 'film') return;
    clearTimeout(timer);
    el('pause').textContent = 'Pause';
  };
  movie.onpause = () => { el('pause').textContent = 'Play'; };
  movie.onended = () => { if (mode === 'film') reveal(); };
  movie.onerror = () => { if (mode === 'film' && movieUrl) fallback(); };
  el('skip-load').onclick = el('skip').onclick = reveal;
  el('pause').onclick = () => {
    if (movie.paused) movie.play().catch(() => { if (mode === 'film') fallback(); });
    else movie.pause();
  };

  function transform(replay = false) {
    if (mode !== (replay ? 'result' : 'dial')) return;
    const entry = selected;
    const version = replay ? token : ++token;
    const fetchMovie = entry.film && mediaAccess();
    const loading = fetchMovie && (movieUrl ? Promise.resolve() : loadMovie(entry, fetchMovie));
    el('caption').textContent = entry.name;
    el('replay').hidden = !loading;
    el('footage').hidden = Boolean(loading);
    audio.cancel();
    screen('charge');
    if (!replay) audio.burst(loading ? null : entry.voice);
    el('guide').textContent = entry.id === 'alien_x' ? 'Motion carried. Reality unlocked.' : 'DNA sequence locked';
    const result = el('outcome');
    if (!replay) result.textContent = 'Starting light sequence…';
    const points = layout();
    preview.setPixelCount(points?.length || 1000);
    if (points) preview.setLayout(points);
    el('art').hidden = entry.watch === 'Vault';
    if (!el('art').hidden) {
      el('art').src = art(entry);
      el('art').alt = entry.name;
    }
    el('result-name').textContent = entry.name;
    el('detail').textContent = entry.effect.detail + (entry.film && !loading ? ' · Connect to Olympia for clips' : '');
    el('voice').hidden = !entry.voice && !(entry.line && fetchMovie);
    el('voice').textContent = entry.id === 'gax' ? 'Battle cry' :
      (entry.voice || entry.line) !== entry.id ? 'Base voice' : 'Voice line';
    const evolution = signals.find(item => item.id === 'ultimate_' + entry.id);
    el('evolve').hidden = !evolution;
    el('evolve').onclick = () => { select(evolution, 1); transform(); };
    el('footage').textContent = entry.link ? 'Watch ' + (entry.id.startsWith('omni_') || entry.id.startsWith('ultimate_')
      ? 'transformation collection' : entry.name) + ' on YouTube ↗' : 'Find show clips on YouTube ↗';
    el('footage').href = entry.link || 'https://www.youtube.com/results?' + new URLSearchParams({
      search_query: 'Cartoon Network Ben 10 ' + entry.name + ' transformation',
    });
    timer = setTimeout(async () => {
      if (!loading) return reveal();
      el('guide').textContent = 'Receiving transmission…';
      el('skip-load').hidden = false;
      timer = setTimeout(fallback, 25000);
      const active = request;
      await loading;
      if (active !== request || version !== token || mode !== 'charge' || !dialog.open) return;
      clearTimeout(timer);
      showMovie();
    }, reduced.matches || replay ? 0 : 1140);
    if (replay) return;

    // The controller keeps playing after the watch closes. Ignore obsolete UI replies.
    play(entry.effect).then(state => {
      if (version !== token) return;
      result.textContent = state === 'live' ? 'Signal live on tree' : state === 'preview' ?
        'Preview · tree disconnected' : 'Signal failed · return to retry';
    }).catch(() => { if (version === token) result.textContent = 'Connection failed'; });
  }

  el('logo').onclick = () => {
    if (++taps === 10) {
      taps = 0;
      select(signals.find(item => item.id === 'alien_x'), 1);
    } else if (mode === 'dial') el('guide').textContent = 'Master control · ' + taps + ' / 10';
  };
  el('sound').onclick = () => { audio.toggle(); soundLabel(); };
  el('replay').onclick = () => transform(true);
  el('voice').onclick = () => audio.voice(selected.voice, 0, selected.line);
  el('prev').onclick = () => rotate(-1);
  el('next').onclick = () => rotate(1);
  el('again').onclick = el('home').onclick = () => { select(selected); el('dial').focus(); };
  el('random').onclick = () => {
    const list = group(selected.watch);
    const offset = 1 + Math.floor(Math.random() * (list.length - 1));
    select(list[(list.indexOf(selected) + offset) % list.length], 1);
  };
  el('grid').onclick = () => {
    cancel();
    screen('grid');
    el('query').value = '';
    search();
  };
  el('query').oninput = search;
  el('dial').onpointerdown = event => {
    touch = event;
    el('dial').setPointerCapture(event.pointerId);
  };
  el('dial').onpointercancel = () => { touch = null; };
  el('dial').onpointerup = event => {
    if (event.pointerId !== touch?.pointerId) return;
    const dx = event.clientX - touch.clientX;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(event.clientY - touch.clientY)) {
      swiped = performance.now();
      rotate(dx < 0 ? 1 : -1);
    }
    touch = null;
  };
  el('dial').onclick = event => { if (!event.detail || performance.now() - swiped > 220) transform(); };
  dialog.onkeydown = event => {
    if (mode !== 'dial' || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    rotate(event.key === 'ArrowLeft' ? -1 : 1);
  };
  dialog.oncancel = event => {
    if (mode === 'dial') return;
    event.preventDefault();
    select(selected);
  };
  dialog.onclose = () => {
    cancel();
    audio.close();
    el('reveal').hidden = true;
    taps = 0;
  };
  document.addEventListener('visibilitychange', () => {
    if (!dialog.open) return;
    if (mode === 'film') {
      if (document.hidden) movie.pause();
      return;
    }
    if (document.hidden) audio.close();
    else audio.start();
  });
  return () => {
    if (dialog.open) return;
    dialog.showModal();
    mode = 'dial';
    audio.start();
    soundLabel();
    watchTabs();
    select(selected);
    el('dial').focus({ preventScroll: true });
  };
}
