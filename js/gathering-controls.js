export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function button(label, action, title) {
  const node = element('button', '', label);
  node.type = 'button';
  node.onclick = action;
  if (title) node.title = title;
  return node;
}

export function sliderGrid(container, labels, getValues, change) {
  const rows = Object.entries(labels).map(([key, name]) => {
    const label = element('label');
    const input = element('input');
    const value = element('span', 'gathering-slider-value');
    input.type = 'range';
    input.min = 0; input.max = 100; input.step = 1;
    input.oninput = () => {
      value.textContent = input.value + '%';
      change(key, Number(input.value) / 100, false);
    };
    input.onchange = () => change(key, Number(input.value) / 100, true);
    label.append(element('span', '', name), input, value);
    container.append(label);
    return { key, input, value };
  });
  return () => {
    const values = getValues();
    for (const { key, input, value } of rows) {
      input.value = Math.round(values[key] * 100);
      value.textContent = input.value + '%';
    }
  };
}

export function orbit(container, entries, select, swipe = false) {
  let position = 0, drag;
  const items = entries.map(([id, title, hue, symbol]) => {
    const control = button('', () => select(id), title);
    control.className = 'gathering-orbit-button';
    control.setAttribute('aria-label', title);
    if (hue) {
      control.style.setProperty('--gem', '#' + hue);
      control.append(element('i', 'gathering-crystal-gem'));
    } else control.textContent = symbol;
    container.append(control);
    return control;
  });
  const wrap = value => (value % items.length + items.length) % items.length;

  function draw(next, active = wrap(Math.round(next))) {
    for (const [index, control] of items.entries()) {
      const theta = (index - next) * Math.PI * 2 / items.length;
      const foreground = (Math.cos(theta) + 1) / 2;
      control.style.setProperty('--x', 50 + Math.sin(theta) * (swipe ? 42 : 40) + '%');
      control.style.setProperty('--y', 48 + Math.cos(theta) * (swipe ? 33 : 40) + '%');
      control.style.setProperty('--depth', swipe ? .68 + foreground * .42 : 1);
      control.style.setProperty('--light', swipe ? .59 + foreground * .41 : 1);
      control.style.zIndex = String(2 + Math.floor(foreground * 10));
      control.setAttribute('aria-pressed', String(index === active));
    }
  }

  function step(direction) { select(entries[wrap(position + direction)][0]); }
  if (swipe) {
    container.onpointerdown = event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    container.onpointermove = event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.engaged && Math.abs(dx) > Math.max(13, Math.abs(dy) * 1.1)) {
        drag.engaged = true;
        container.setPointerCapture(event.pointerId);
      }
      if (drag.engaged) { container.dataset.dragging = ''; draw(position - dx / (container.clientWidth / 5 || 63), wrap(position)); }
    };
    container.onpointerup = event => {
      if (drag?.id !== event.pointerId) return;
      const diff = event.clientX - drag.x;
      if (drag.engaged) step(Math.abs(diff) > 22 ? -Math.sign(diff) * Math.max(1, Math.round(Math.abs(diff) / (container.clientWidth / 5 || 63))) : 0);
      delete container.dataset.dragging;
      drag = undefined;
    };
    container.onpointercancel = () => { drag = undefined; delete container.dataset.dragging; draw(position); };
    container.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    };
  }
  return { show(id) { position = Math.max(0, entries.findIndex(entry => entry[0] === id)); draw(position); }, step };
}
