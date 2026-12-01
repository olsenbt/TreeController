import { makeCryPlayer } from './pokemon-cry.js';

const TYPE_COLORS = {
  normal: '#d4b59c', fire: '#f2a07b', water: '#79c6ec', electric: '#f7d569',
  grass: '#93d5a0', ice: '#a3e5eb', fighting: '#dc8b88', poison: '#bc91e0',
  ground: '#d2a87b', flying: '#a5b5ed', psychic: '#efa5ce', bug: '#bdd276',
  rock: '#c9b88b', ghost: '#a297d5', dragon: '#a899e9', dark: '#a9a3af',
  steel: '#a9c3cb', fairy: '#ecaacb',
};
const night = '#19392e';
const neutral = '#8ec9b1';
const root = 'https://pokeapi.co/api/v2/pokemon/';
const sprites = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
const blackWhiteSprites = sprites + 'versions/generation-v/black-white/animated/';
const $ = id => document.getElementById(id);

export function pokemonSprite(entry) {
  return sprites + entry.id + '.png';
}

function revealSprites(entry) {
  const still = pokemonSprite(entry);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return [still];
  const sources = [];
  if (entry.id <= 649) sources.push(blackWhiteSprites + entry.id + '.gif');
  return [...sources, sprites + 'other/showdown/' + entry.id + '.gif', still];
}

function rgb(hex) {
  return hex.match(/[a-f0-9]{2}/gi).map(channel => parseInt(channel, 16));
}

function mix(first, second, amount) {
  const target = rgb(second);
  return 'rgb(' + rgb(first).map((channel, index) => Math.round(channel + (target[index] - channel) * amount)).join(',') + ')';
}

function renderLandscape(canvas, color, spotlight) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  const fill = (shade, x, y, w, h) => {
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, w, h);
  };
  const band = (depth, y, h) => fill(mix(color, night, depth), 0, y, width, h);
  band(.31, 0, 24);
  band(.19, 24, 23);
  band(.10, 47, 19);

  const glow = mix(color, '#fff5c9', .76);
  const dust = mix(color, '#fff5c9', .46);
  for (let i = 0; i < 24; i++) {
    const x = (i * 61 + 9) % width;
    const y = (i * 17 + 6) % 50;
    const size = i % 7 === 0 ? 2 : 1;
    fill(i % 4 === 0 ? glow : dust, x, y, size, size);
  }

  function pine(x, floor, size, shade) {
    const tier = Math.round(size / 5);
    for (let i = 0; i < 5; i++) {
      const half = Math.max(1, Math.round(i * size / 8));
      fill(shade, x - half, floor - size + i * tier, half * 2 + 1, tier);
    }
    fill(shade, x - 1, floor - 1, 3, 5);
  }

  const far = mix(color, night, .37);
  for (const [x, y, size] of [[9, 62, 23], [23, 63, 16], [37, 66, 10],
    [122, 66, 12], [137, 65, 19], [154, 66, 28]]) pine(x, y, size, far);
  band(.36, 66, height - 66);
  const near = mix(color, night, .65);
  pine(6, 76, 26, near);
  pine(154, 79, 27, near);
  fill(near, 0, 80, width, 4);

  if (spotlight) {
    fill(dust, 46, 75, 68, 4);
    fill(glow, 53, 73, 54, 4);
    fill(glow, 60, 71, 40, 3);
    for (const [x, y] of [[54, 41], [102, 30], [115, 55]]) {
      fill(glow, x + 1, y, 1, 3);
      fill(glow, x, y + 1, 3, 1);
    }
  } else {
    for (const x of [30, 80, 130]) {
      fill(far, x - 12, 75, 24, 3);
      fill(dust, x - 9, 73, 18, 2);
    }
  }
}

export function makePokemonDraw(confirm) {
  const dialog = $('pokemon-draw');
  const reveal = $('draw-reveal');
  const stage = $('draw-stage');
  const landscape = $('draw-landscape');
  const instruction = $('draw-instruction');
  const choices = $('draw-choices');
  const confirmation = $('draw-confirm');
  const identity = $('draw-ident');
  const type = $('draw-type');
  const palette = $('draw-palette');
  const image = $('draw-image');
  const cry = makeCryPlayer($('draw-sound'));
  const typeById = new Map();
  let selected;
  let selectedControl;
  let drawNumber = 0;

  function typeFor(entry) {
    const cached = typeById.get(entry.id);
    if (cached) return cached;
    const details = { types: [] };
    details.ready = fetch(root + entry.id + '/').then(response => {
      if (!response.ok) throw Error('Type unavailable');
      return response.json();
    }).then(data => {
      details.types = data.types.map(item => item.type.name);
      details.species = data.species?.name;
      return details.types;
    }).catch(() => {
      typeById.delete(entry.id);
      return [];
    });
    typeById.set(entry.id, details);
    return details;
  }

  function accent(color, active) {
    stage.style.setProperty('--draw-accent', color);
    renderLandscape(landscape, color, active);
  }

  function setPhase(confirming) {
    stage.dataset.phase = confirming ? 'confirm' : selected ? 'revealed' : 'select';
    choices.hidden = confirming;
    confirmation.hidden = !confirming;
    instruction.textContent = confirming ? 'Use ' + selected.name + '’s colors on the tree?' :
      selected ? 'Tap the highlighted ball again to choose.' : 'Tap a Poké Ball to reveal a Pokémon.';
  }

  function showChoice(entry, control) {
    if (selected === entry) {
      setPhase(true);
      $('draw-back').focus();
      return;
    }
    selected = entry;
    selectedControl = control;
    const currentDraw = ++drawNumber;
    const details = typeFor(entry);
    cry.play(entry, details.species);
    for (const choice of choices.children) {
      choice.toggleAttribute('data-selected', choice === control);
      choice.setAttribute('aria-pressed', String(choice === control));
      choice.setAttribute('aria-label', 'Reveal Poké Ball ' + choice.dataset.number);
    }
    control.setAttribute('aria-label', 'Choose ' + entry.name);
    setPhase(false);
    accent('#' + entry.palette[0], true);
    identity.hidden = false;
    $('draw-name').textContent = entry.name;
    type.hidden = true;
    palette.replaceChildren(...entry.palette.map(color => {
      const swatch = document.createElement('span');
      swatch.style.setProperty('--choice-color', '#' + color);
      return swatch;
    }));
    palette.hidden = false;

    reveal.hidden = true;
    image.alt = entry.name;
    reveal.style.setProperty('--hop-from', ['-28cqw', '0px', '28cqw'][Number(control.dataset.number) - 1]);
    showSprite(entry, currentDraw);

    details.ready.then(types => {
      if (selected !== entry || drawNumber !== currentDraw || !dialog.open || !types.length) return;
      accent(TYPE_COLORS[types[0]] || TYPE_COLORS.normal, true);
      type.textContent = types.join(' / ');
      type.hidden = false;
    });
  }

  async function showSprite(entry, currentDraw) {
    for (const source of revealSprites(entry)) {
      if (drawNumber !== currentDraw || !dialog.open) return;
      image.src = source;
      try {
        await image.decode();
      } catch {
        continue;
      }
      if (drawNumber !== currentDraw || !dialog.open) return;
      reveal.hidden = false;
      reveal.classList.remove('hopping');
      void reveal.offsetWidth;
      reveal.classList.add('hopping');
      return;
    }
  }

  $('draw-back').addEventListener('click', () => {
    setPhase(false);
    selectedControl.focus();
  });

  $('draw-apply').addEventListener('click', () => {
    if (!selected) return;
    const entry = selected;
    dialog.close();
    confirm(entry);
  });

  dialog.addEventListener('close', () => {
    cry.reset();
    selected = selectedControl = undefined;
    drawNumber++;
  });

  return pokemon => {
    const remaining = [...pokemon];
    const drawn = [];
    while (drawn.length < 3 && remaining.length) {
      drawn.push(remaining.splice(Math.floor(Math.random() * remaining.length), 1)[0]);
    }
    selected = selectedControl = undefined;
    drawNumber++;
    identity.hidden = reveal.hidden = palette.hidden = true;
    accent(neutral, false);
    setPhase(false);
    choices.replaceChildren(...drawn.map((entry, index) => {
      const sprite = new Image();
      sprite.src = revealSprites(entry)[0];
      const details = typeFor(entry);
      cry.prepare(entry, details.species);
      const control = document.createElement('button');
      const ball = document.createElement('span');
      control.type = 'button';
      control.className = 'draw-choice';
      control.dataset.number = index + 1;
      control.setAttribute('aria-label', 'Reveal Poké Ball ' + (index + 1));
      control.setAttribute('aria-pressed', 'false');
      ball.className = 'ball-symbol';
      ball.setAttribute('aria-hidden', 'true');
      control.append(ball);
      control.addEventListener('click', () => showChoice(entry, control));
      return control;
    }));
    dialog.showModal();
  };
}
