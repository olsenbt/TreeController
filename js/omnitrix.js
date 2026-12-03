import { alienEffects } from './omnitrix-aliens.js';
import { getStored, setStored } from './storage.js';

const media = (alien, suffix) => new URL('../assets/omnitrix/' + alien.id + suffix, import.meta.url).href;
const motion = matchMedia('(prefers-reduced-motion: reduce)');

export function makeOmnitrix(dialog, play) {
  const byId = id => dialog.querySelector('#' + id);
  const dial = byId('omni-dial');
  const carousel = byId('omni-carousel');
  const reveal = byId('omni-reveal');
  const portrait = byId('omni-portrait');
  const returnButton = byId('omni-return');
  const sound = byId('omni-sound');
  const status = byId('omni-status');
  const preloaded = new Map();
  let index = 0;
  let state = 'select';
  let muted = getStored('omnitrix_audio') === 'muted';
  let audio;
  let pendingPlay;
  let generation = 0;
  let timer;
  let touch;
  let swipeAt = -Infinity;

  function warmArt(alien) {
    if (preloaded.has(alien.id)) return;
    const image = new Image();
    image.src = media(alien, '.webp');
    preloaded.set(alien.id, image);
  }

  const slides = alienEffects.map(alien => {
    const slide = document.createElement('span');
    const image = document.createElement('img');
    slide.className = 'omni-slide';
    slide.dataset.slot = '3';
    slide.setAttribute('aria-hidden', 'true');
    image.src = media(alien, '-silhouette.webp');
    image.alt = '';
    image.draggable = false;
    slide.append(image);
    carousel.append(slide);
    return slide;
  });

  function stopAudio() {
    audio?.pause();
    audio = undefined;
  }

  function updateSound() {
    sound.textContent = muted ? 'Sound off' : 'Sound on';
    sound.setAttribute('aria-pressed', String(!muted));
  }

  function select(position, restoreFocus = false) {
    if (state === 'transform') return;
    const previousState = state;
    generation++;
    stopAudio();
    index = (position + alienEffects.length) % alienEffects.length;
    const alien = alienEffects[index];
    state = 'select';
    dialog.dataset.phase = state;
    dialog.style.setProperty('--alien-accent', '#' + alien.colors[1]);
    reveal.hidden = true;
    dial.disabled = false;
    byId('omni-previous').disabled = false;
    byId('omni-next').disabled = false;
    byId('omni-index').textContent = `${index + 1} / ${alienEffects.length}`;
    byId('omni-selected').textContent = alien.name;
    dial.setAttribute('aria-label', 'Transform into ' + alien.name);
    for (const [position, slide] of slides.entries()) {
      const length = alienEffects.length;
      const offset = (position - index + length + length / 2) % length - length / 2;
      slide.dataset.slot = String(Math.max(-2, Math.min(2, offset)));
    }
    warmArt(alien);
    warmArt(alienEffects[(index + 1) % alienEffects.length]);
    status.textContent = 'Swipe the dial to cycle. Press the center to transform.';
    if (restoreFocus || previousState === 'reveal') dial.focus();
  }

  function transform() {
    if (state !== 'select') return;
    const alien = alienEffects[index];
    const transition = ++generation;
    state = 'transform';
    dialog.dataset.phase = state;
    dial.disabled = byId('omni-previous').disabled = byId('omni-next').disabled = true;
    status.textContent = 'Transforming…';
    portrait.src = media(alien, '.webp');
    portrait.alt = alien.name;
    byId('omni-name').textContent = alien.name;
    byId('omni-effect').textContent = alien.detail;
    if (!muted) {
      stopAudio();
      audio = new Audio(media(alien, '-show.mp3'));
      audio.volume = .72;
      audio.play().catch(() => {});
    }
    let outcome = 'pending';
    const updateStatus = () => {
      if (transition !== generation || !dialog.open || state !== 'reveal') return;
      status.textContent = {
        pending: 'Connecting the tree effect…', live: 'Effect playing on the tree.', preview: 'Effect previewed in the app.',
        failed: 'The tree couldn’t start the effect. Return to the dial to try again.',
      }[outcome];
    };
    const start = (pendingPlay || Promise.resolve()).then(() => {
      if (transition === generation && dialog.open) return play(alien);
    });
    pendingPlay = start.then(result => {
      outcome = result || 'failed';
      updateStatus();
    }, () => {
      outcome = 'failed';
      updateStatus();
    });
    timer = setTimeout(() => {
      if (transition !== generation || !dialog.open) return;
      state = 'reveal';
      dialog.dataset.phase = state;
      reveal.hidden = false;
      updateStatus();
      returnButton.focus();
    }, motion.matches ? 0 : 540);
  }

  byId('omni-previous').addEventListener('click', () => select(index - 1));
  byId('omni-next').addEventListener('click', () => select(index + 1));
  returnButton.addEventListener('click', () => select(index, true));
  sound.addEventListener('click', () => {
    muted = !muted;
    setStored('omnitrix_audio', muted ? 'muted' : 'on');
    if (muted) stopAudio();
    updateSound();
  });
  dial.addEventListener('click', event => {
    if (event.detail && performance.now() - swipeAt <= 220) return;
    const slot = Number(event.target.closest('.omni-slide')?.dataset.slot);
    if (event.detail && (slot === -1 || slot === 1)) select(index + slot);
    else transform();
  });
  dial.addEventListener('pointerdown', event => { touch = [event.pointerId, event.clientX, event.clientY]; });
  dial.addEventListener('pointercancel', () => { touch = undefined; });
  dial.addEventListener('pointerup', event => {
    if (touch?.[0] !== event.pointerId) return;
    const dx = event.clientX - touch[1];
    if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(event.clientY - touch[2])) {
      swipeAt = performance.now();
      select(index + (dx < 0 ? 1 : -1));
    }
    touch = undefined;
  });
  dialog.addEventListener('keydown', event => {
    if (state !== 'select' || event.altKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(index + (event.key === 'ArrowRight' ? 1 : -1));
  });
  dialog.addEventListener('cancel', event => {
    if (state !== 'reveal') return;
    event.preventDefault();
    select(index, true);
  });
  dialog.addEventListener('close', () => {
    generation++;
    state = 'select';
    clearTimeout(timer);
    stopAudio();
  });

  return () => {
    if (dialog.open) return;
    updateSound();
    select(index);
    dialog.showModal();
    dial.focus();
  };
}
