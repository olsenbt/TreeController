const node = (tag, label, style) => {
  const item = document.createElement(tag);
  if (label) item.textContent = label;
  if (style) item.className = style;
  return item;
};

export function makeAdventPicker({ play, fetchMedia }) {
  const dialog = node('dialog', '', 'advent-picker');
  dialog.id = 'private-advent';
  const title = node('h2', '', 'picker-title');
  title.id = 'private-advent-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = node('button', 'Close', 'picker-close');
  const sound = node('button', 'Sound on', 'picker-sound');
  const header = node('header');
  const label = node('span', '', 'picker-date');
  header.append(label, sound, close);
  const roster = node('div', '', 'picker-roster');
  const stage = node('div', '', 'picker-stage');
  const instructions = node('p', 'Swipe or use the arrows to browse.', 'picker-instructions');
  const variants = node('div', '', 'picker-variants');
  const name = node('h3', '', 'picker-name');
  const detail = node('p', '', 'picker-detail');
  const counter = node('span', '', 'picker-counter');
  const activate = node('button', 'Put on the tree', 'picker-activate');
  const result = node('section', '', 'picker-result');
  result.setAttribute('aria-live', 'polite');
  result.hidden = true;
  roster.append(stage, name, detail, counter, activate, instructions);
  dialog.append(header, title, variants, roster, result);
  document.body.append(dialog);

  let gift, group = 0, current = 0, playback = 0, touch;
  let audioContext, track;
  let media = new Map();
  let off = false;
  let playing = false;

  function audioReady() {
    try {
      const Device = window.AudioContext || window.webkitAudioContext;
      audioContext ||= new Device();
      audioContext.resume().catch(() => {});
    } catch {}
  }

  function asset(file) {
    if (!media.has(file)) media.set(file, fetchMedia(file).then(response => response.blob()));
    return media.get(file);
  }

  function stopAudio() {
    if (!track) return;
    track.stop();
    track = undefined;
  }

  async function audio(file, loop, epoch) {
    if (off || !file || !audioContext) return 0;
    try {
      const bytes = await (await asset(file)).arrayBuffer();
      const buffer = await audioContext.decodeAudioData(bytes);
      if (epoch !== playback || off || !dialog.open) return 0;
      stopAudio();
      const source = audioContext.createBufferSource();
      const volume = audioContext.createGain();
      volume.gain.value = loop ? .44 : .76;
      source.buffer = buffer;
      source.loop = loop;
      source.connect(volume);
      volume.connect(audioContext.destination);
      source.start();
      track = source;
      source.onended = () => {
        source.disconnect();
        volume.disconnect();
        if (track === source) track = undefined;
      };
      return buffer.duration;
    } catch { return 0; }
  }

  function drawPortrait(entry, parent) {
    const picture = node('img');
    picture.alt = '';
    picture.decoding = 'async';
    parent.append(picture);
    const generation = media;
    asset(entry.portrait).then(blob => {
      if (!picture.isConnected || media !== generation) return;
      const url = URL.createObjectURL(blob);
      picture.onload = picture.onerror = () => URL.revokeObjectURL(url);
      picture.src = url;
    }).catch(() => {});
  }

  function entries() {
    return gift.characters.filter(entry => entry.group === group);
  }

  function step(offset) {
    if (playing) return;
    current = (current + offset + entries().length) % entries().length;
    render(offset);
  }

  function render(direction = 0) {
    const list = entries();
    const entry = list[current];
    name.textContent = entry.name;
    detail.textContent = entry.effectName;
    counter.textContent = String(current + 1).padStart(2, '0') + ' / ' + list.length;
    stage.replaceChildren();
    for (const offset of [-1, 0, 1]) {
      const neighbor = list[(current + offset + list.length) % list.length];
      const card = node(offset ? 'button' : 'div', '', 'picker-card');
      card.style.setProperty('--picker-color', '#' + neighbor.colors[1]);
      if (offset) {
        card.setAttribute('aria-label', (offset < 0 ? 'Previous: ' : 'Next: ') + neighbor.name);
        card.onclick = () => step(offset);
      } else card.classList.add('picker-active');
      drawPortrait(neighbor, card);
      if (offset) card.append(node('span', neighbor.name));
      stage.append(card);
    }
    if (direction && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stage.animate([{ transform: 'translateX(' + (direction * 18) + 'px)', opacity: .65 },
                     { transform: 'none', opacity: 1 }], { duration: 175, easing: 'ease-out' });
    }
    for (const [index, tab] of [...variants.children].entries()) tab.setAttribute('aria-pressed', String(index === group));
  }

  function clear() {
    playback++;
    playing = false;
    stopAudio();
    media = new Map();
    if (dialog.open) dialog.close();
  }

  async function select() {
    if (playing) return;
    playing = true;
    audioReady();
    stopAudio();
    const entry = entries()[current];
    const epoch = ++playback;
    roster.hidden = variants.hidden = true;
    result.hidden = false;
    result.replaceChildren(node('div', '', 'picker-result-art'), node('h3', entry.name), node('p', entry.tagline),
      node('small', entry.effectName));
    drawPortrait(entry, result.firstChild);
    const menuButton = node('button', 'Back to characters', 'picker-activate');
    let returnTimer = setTimeout(back, 7300);
    function back() {
      if (epoch !== playback || !dialog.open) return;
      clearTimeout(returnTimer);
      stopAudio();
      playing = false;
      result.hidden = true;
      roster.hidden = variants.hidden = false;
      menuButton.disabled = true;
      audio(gift.menu, true, ++playback);
      activate.focus();
    }
    menuButton.onclick = back;
    result.append(menuButton);
    menuButton.focus();
    const launch = play({ script: entry.script, name: entry.effectName, colors: entry.colors, requiresUpdatedPi: true });
    Promise.resolve(launch).then(ok => {
      if (epoch === playback && !ok) result.querySelector('small').textContent = 'Tree unavailable';
    }).catch(() => {});
    const length = await audio(entry.jingle || gift.jingle, false, epoch);
    if (epoch !== playback) return;
    clearTimeout(returnTimer);
    returnTimer = setTimeout(back, Math.max(2600, length * 1000 + 140));
  }

  close.onclick = clear;
  activate.onclick = select;
  sound.onclick = () => {
    off = !off;
    sound.textContent = off ? 'Sound off' : 'Sound on';
    audioReady();
    if (off) stopAudio();
    else if (!playing) audio(gift.menu, true, playback);
  };
  dialog.addEventListener('cancel', event => { event.preventDefault(); clear(); });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
      if (!playing) activate.focus();
    }
  });
  stage.addEventListener('pointerdown', event => { touch = [event.pointerId, event.clientX, event.clientY]; });
  stage.addEventListener('pointercancel', () => { touch = undefined; });
  stage.addEventListener('pointerup', event => {
    if (touch?.[0] !== event.pointerId) return;
    const [, x, y] = touch;
    touch = undefined;
    const distance = event.clientX - x;
    if (Math.abs(distance) > 34 && Math.abs(distance) > Math.abs(event.clientY - y)) {
      step(distance > 0 ? -1 : 1);
      activate.focus();
    }
  });

  return {
    open(data) {
      if (dialog.open) return;
      gift = data;
      current = group = 0;
      title.textContent = gift.name;
      label.textContent = 'December ' + gift.day;
      variants.replaceChildren(...gift.groups.map((labelText, index) => {
        const tab = node('button', labelText);
        tab.onclick = () => { group = index; current = 0; render(); };
        return tab;
      }));
      result.hidden = true;
      roster.hidden = variants.hidden = false;
      audioReady();
      dialog.showModal();
      render();
      activate.focus();
      audio(gift.menu, true, ++playback);
      for (const file of new Set(gift.characters.map(entry => entry.jingle || gift.jingle))) asset(file).catch(() => {});
    },
    close: clear,
  };
}
