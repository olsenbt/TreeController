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

export function orbit(container, entries, select, preview) {
  let position = 0, target = 0, drag, animation, swallowClick = false;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pedestal = container.querySelector('.gathering-pedestal img');
  const items = entries.map(([id, title, hue, url]) => {
    const control = button('', () => select(id), title);
    control.className = 'gathering-orbit-button';
    control.setAttribute('aria-label', title);
    control.style.setProperty('--gem', '#' + hue);
    const gem = element('img', 'gathering-crystal-gem');
    gem.src = url; gem.alt = ''; gem.draggable = false; gem.decoding = 'async';
    control.append(gem);
    container.append(control);
    return control;
  });
  const wrap = value => (value % items.length + items.length) % items.length;

  let drawn = -1;
  function draw() {
    const active = wrap(drag?.start == null ? target : Math.round(position));
    if (drawn !== active) {
      drawn = active;
      pedestal.src = entries[active][3];
      pedestal.style.setProperty('--gem', '#' + entries[active][2]);
      preview(entries[active][0]);
    }
    for (const [index, control] of items.entries()) {
      const theta = (index - position) * Math.PI * 2 / items.length;
      const foreground = (Math.cos(theta) + 1) / 2;
      control.style.setProperty('--x', 50 + Math.sin(theta) * 41 + '%');
      control.style.setProperty('--y', 50 + Math.cos(theta) * 31 + '%');
      control.style.setProperty('--depth', .59 + foreground * .47);
      control.style.setProperty('--light', .48 + foreground * .52);
      control.style.zIndex = String(2 + Math.floor(foreground * 50));
      control.setAttribute('aria-pressed', String(index === active));
    }
  }

  function ease(from, to) {
    cancelAnimationFrame(animation);
    const started = performance.now();
    function animate(time) {
      const progress = reduced.matches ? 1 : Math.min(1, (time - started) / 275);
      position = from + (to - from) * (1 - (1 - progress)**3);
      draw();
      if (progress < 1) animation = requestAnimationFrame(animate);
    }
    animation = requestAnimationFrame(animate);
  }

  function step(direction) { select(entries[wrap(target + direction)][0]); }
  container.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    swallowClick = false;
    drag = { x: event.clientX, y: event.clientY, lastX: event.clientX, time: event.timeStamp, id: event.pointerId, speed: 0 };
  };
  const spacing = () => Math.max(32, container.clientWidth / 5.1);
  container.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (drag.start == null && Math.abs(dx) > Math.max(8, Math.abs(dy) * 1.1)) {
      cancelAnimationFrame(animation);
      drag.start = position;
      container.setPointerCapture(event.pointerId);
    }
    if (drag.start == null) return;
    drag.speed = .45 * drag.speed + .55 * (event.clientX - drag.lastX) / Math.max(8, event.timeStamp - drag.time);
    drag.lastX = event.clientX; drag.time = event.timeStamp;
    position = drag.start - dx / spacing();
    draw();
  };
  container.onpointerup = event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.start != null) {
      const drift = event.timeStamp - drag.time > 95 ? 0 : Math.max(-1.2, Math.min(1.2, drag.speed * 95 / spacing()));
      const next = Math.round(position - drift);
      swallowClick = true;
      drag = undefined;
      select(entries[wrap(next)][0]);
    }
    drag = undefined;
  };
  container.onpointercancel = () => { drag = undefined; ease(position, target); };
  container.addEventListener('click', event => {
    if (!swallowClick || event.detail === 0) return;
    swallowClick = false;
    event.stopImmediatePropagation();
  }, true);
  container.onkeydown = event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    step(event.key === 'ArrowRight' ? 1 : -1);
  };
  return { show(id) {
    const index = entries.findIndex(entry => entry[0] === id);
    if (index < 0) return;
    target = index + Math.round((position - index) / items.length) * items.length;
    if (drawn < 0 || Math.abs(position - target) < .002) { position = target; draw(); }
    else ease(position, target);
  }, step };
}
