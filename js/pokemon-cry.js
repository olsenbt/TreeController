import { getStored, setStored } from './storage.js';

const cries = 'https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/';
const showdownCries = 'https://play.pokemonshowdown.com/audio/cries/';
const lastBlackWhitePokemon = 649;

export function makeCryPlayer(toggle) {
  const storageKey = 'tree_pokemon_audio';
  const prepared = new Map();
  let enabled = getStored(storageKey) !== 'muted';
  let active;

  function prepare(entry, species = entry.slug) {
    if (!enabled) return undefined;
    const existing = prepared.get(entry.id);
    if (existing && existing.species === species) return existing.audio;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = .55;
    const oggType = 'audio/ogg; codecs="vorbis"';
    const sources = [];
    if (entry.id <= lastBlackWhitePokemon) {
      sources.push([cries + 'legacy/' + entry.id + '.ogg', oggType]);
    }
    sources.push([cries + 'latest/' + entry.id + '.ogg', oggType]);
    if (species) {
      const file = species.toLowerCase().replace(/[^a-z0-9]/g, '');
      sources.push([showdownCries + file + '.mp3', 'audio/mpeg']);
    }
    audio.replaceChildren(...sources.map(([url, format]) => {
      const source = document.createElement('source');
      source.src = url;
      source.type = format;
      return source;
    }));
    audio.load();
    prepared.set(entry.id, { audio, species });
    return audio;
  }

  function stop() {
    active?.pause();
    active = undefined;
  }

  function play(entry, species) {
    stop();
    const audio = prepare(entry, species);
    if (!audio) return;
    active = audio;
    audio.currentTime = 0;
    // Keep playback inside the tap handler for Safari, even if media is still loading.
    audio.play().catch(() => {
      if (active === audio) active = undefined;
    });
  }

  function reset() {
    stop();
    prepared.clear();
  }

  function updateToggle() {
    toggle.setAttribute('aria-pressed', String(enabled));
    toggle.title = enabled ? 'Mute reveal sound' : 'Unmute reveal sound';
  }

  updateToggle();
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    setStored(storageKey, enabled ? 'on' : 'muted');
    if (!enabled) reset();
    updateToggle();
  });

  return { play, prepare, reset };
}
