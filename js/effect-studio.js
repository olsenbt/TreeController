import { getStored, setStored } from './storage.js';
import { patterns, layers, studioEffect, validRecipe } from './studio-patterns.js';

const storageKey = 'tree_studio_effects_v1';
const presets = [
  ['Candy cane', 'ff0000', 'ffffff'], ['Evergreen', '00ff44', 'ff0000'],
  ['Fire', 'ff1600', 'ffb000'], ['Lagoon', '0033ff', '00ffbc'],
  ['Electric', '8500ff', '00deff'], ['Berry', 'ff0063', 'ffb000'],
];

export function makeEffectStudio(view, { play, toast, showAction, button, node, icon }) {
  const field = key => document.getElementById('fx-' + key);
  const editor = field('editor');
  const colorFields = ['base', 'accent', 'tint'];
  let editing = null;
  let connection;
  let saved = [];
  try {
    const list = JSON.parse(getStored(storageKey));
    if (Array.isArray(list)) saved = list.filter(validRecipe);
  } catch { /* Ignore unreadable browser data. */ }

  for (const [key, [title]] of Object.entries(patterns)) field('pattern').add(new Option(title, key));
  for (const [key, [title]] of Object.entries(layers)) field('layer').add(new Option(title, key));

  function recipe() {
    return {
      name: field('name').value.trim(), pattern: field('pattern').value,
      seconds: Number(field('speed').value), layer: field('layer').value,
      strength: Number(field('strength').value),
      colors: colorFields.map(key => field(key).value.slice(1)),
    };
  }

  function pair(element, [base, accent]) {
    element.style.setProperty('--base', '#' + base);
    element.style.setProperty('--accent', '#' + accent);
    return element;
  }

  function preview() {
    const value = recipe();
    field('hint').textContent = patterns[value.pattern][1];
    field('tint-label').hidden = field('strength-label').hidden = value.layer === 'none';
    field('level').value = value.strength + '%';
    [...field('presets').children].forEach((control, i) => {
      control.setAttribute('aria-pressed', presets[i][1] === value.colors[0] && presets[i][2] === value.colors[1]);
    });
    view.setEffect(studioEffect(value));
  }

  for (const [name, base, accent] of presets) {
    const control = pair(button(), [base, accent]);
    control.title = name;
    control.setAttribute('aria-label', name + ' colors');
    control.onclick = () => {
      field('base').value = '#' + base;
      field('accent').value = '#' + accent;
      preview();
    };
    field('presets').append(control);
  }
  field('swap').onclick = () => {
    const a = field('base'), b = field('accent');
    [a.value, b.value] = [b.value, a.value];
    preview();
  };
  editor.oninput = event => {
    if (event.target !== field('name')) preview();
  };

  function select(value) {
    editing = value;
    field('save').textContent = value ? 'Update' : 'Save';
    field('editing').hidden = !value;
    if (value) {
      for (const key of ['name', 'pattern', 'layer', 'strength']) field(key).value = value[key];
      field('speed').value = value.seconds;
      colorFields.forEach((key, i) => { field(key).value = '#' + value.colors[i]; });
    } else editor.reset();
    preview();
  }

  function persist(message) {
    const stored = setStored(storageKey, JSON.stringify(saved));
    toast(stored ? message : 'Storage unavailable. Changes only last in this tab.');
    library();
  }

  function save(copy) {
    const value = recipe();
    if (!value.name || !validRecipe(value) || /[\x00-\x1f\x7f]/.test(value.name)) {
      toast('Give your effect a name.');
      field('name').focus();
      return;
    }
    const original = copy ? null : editing;
    if (saved.some(item => item !== original && item.name.toLowerCase() === value.name.toLowerCase())) {
      toast('Choose a different name for this effect.');
      field('name').select();
      return;
    }
    saved = [value, ...saved.filter(item => item !== original)];
    select(value);
    persist('Saved ' + value.name + '.');
  }
  editor.onsubmit = event => { event.preventDefault(); save(false); };
  field('copy').onclick = () => save(true);
  field('new').onclick = () => select(null);
  field('play').onclick = () => play(studioEffect(recipe()));

  function library() {
    field('library').replaceChildren(...saved.map(value => {
      const card = node('div', 'panel fx-saved');
      const edit = button('fx-load', value.name);
      edit.append(node('small', '', 'Edit · ' + patterns[value.pattern][0]));
      edit.onclick = () => { select(value); window.scrollTo(0, 0); };
      const start = button('secondary-button', 'Play');
      start.setAttribute('aria-label', 'Play ' + value.name);
      start.onclick = () => play(studioEffect(value));
      const remove = button('icon-button');
      remove.append(icon('close'));
      remove.setAttribute('aria-label', 'Delete ' + value.name);
      remove.onclick = () => showAction('Delete ' + value.name + '?', 'Remove this effect from this browser.', 'Delete', () => {
        saved = saved.filter(item => item !== value);
        if (editing === value) select(null);
        persist('Effect deleted.');
      });
      card.append(pair(node('span', 'fx-pair'), value.colors), edit, start, remove);
      return card;
    }));
    if (connection) sync(connection);
    if (!saved.length) field('library').append(node('p', '', 'Name your first mix and tap Save to keep it here.'));
  }

  function sync(state) {
    connection = state;
    const { connected, busy, tree, count } = state;
    field('count').textContent = count.toLocaleString() + ' LEDs';
    field('play').disabled = busy;
    field('play').querySelector('span').textContent = busy ? 'Please wait…' :
      connected ? 'Play on ' + tree : 'Preview in Effects';
    for (const start of field('library').querySelectorAll('.secondary-button')) {
      start.disabled = busy;
      start.textContent = connected ? 'Play' : 'Preview';
    }
  }

  library();
  preview();
  return { sync, refresh: preview };
}
