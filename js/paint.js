import { parseColor } from './tree-preview.js';

const $ = id => document.getElementById(id);

export function makePainter({ snapshot, submit }) {
  let frame;
  let stroke;
  let color;
  let erasing = false;
  const undo = [];

  function pushUndo(changes) {
    if (!changes.size) return;
    undo.push(changes);
    if (undo.length > 20) undo.shift();
    $('undo-paint').disabled = false;
  }

  function apply(changes, clear = false) {
    for (const [index, ...rgb] of changes) frame.set(rgb, index * 3);
    submit(frame, changes, clear);
  }

  $('brush-size').addEventListener('input', event => {
    $('brush-size-value').textContent = event.target.value + ' px';
  });
  function setEraser(value) {
    erasing = value;
    $('eraser').setAttribute('aria-pressed', String(value));
  }
  $('eraser').addEventListener('click', () => setEraser(!erasing));
  $('brush-color').addEventListener('input', () => setEraser(false));
  for (const swatch of document.querySelectorAll('[data-brush]')) {
    swatch.addEventListener('click', () => {
      $('brush-color').value = swatch.dataset.brush;
      setEraser(false);
    });
  }
  $('undo-paint').addEventListener('click', () => {
    const revert = undo.pop();
    if (!revert) return;
    apply([...revert].map(([id, rgb]) => [id, ...rgb]));
    $('undo-paint').disabled = !undo.length;
  });
  $('clear-paint').addEventListener('click', () => {
    frame = snapshot();
    const old = new Map();
    for (let index = 0; index < frame.length; index += 3) {
      if (frame[index] || frame[index + 1] || frame[index + 2]) old.set(index / 3, frame.slice(index, index + 3));
    }
    pushUndo(old);
    frame.fill(0);
    apply([], true);
  });

  return {
    reset() {
      undo.length = 0;
      frame = stroke = undefined;
      $('undo-paint').disabled = true;
    },
    brushSize: () => Number($('brush-size').value),
    onStrokeStart() {
      frame = snapshot();
      stroke = new Map();
      color = erasing ? [0, 0, 0] : parseColor($('brush-color').value, .30);
    },
    onPaint(hits) {
      if (!stroke) return;
      const changes = [];
      for (const id of hits) {
        if (stroke.has(id)) continue;
        const old = frame.slice(id * 3, id * 3 + 3);
        if (old.every((value, index) => value === color[index])) continue;
        stroke.set(id, old);
        changes.push([id, ...color]);
      }
      if (changes.length) apply(changes);
    },
    onStrokeEnd() {
      if (stroke) pushUndo(stroke);
      stroke = undefined;
    }
  };
}
