import { swatches } from './effects.js';
import { adventPreviews } from './advent.js';
import { spatialPreviews } from './spatial-previews.js';
import { alienPreviews } from './omnitrix-aliens.js';

const TAU = Math.PI * 2;
const mapRequest = fetch('./assets/led-preview.json').then(response => {
  if (!response.ok) throw Error('LED map unavailable');
  return response.json();
}).catch(() => null);

export function parseColor(hex, level = 1) {
  const value = Number.parseInt(hex.replace('#', ''), 16);
  return [value >> 16, (value >> 8) & 255, value & 255].map(channel => Math.round(channel * level));
}

export function initTreePreview(canvas, callbacks = {}) {
  const ctx = canvas.getContext('2d');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let w = 0, h = 0;
  let model, projected = [], effect, colors = [], actual, customPreview;
  let effectStarted = 0;
  let yaw = -.24, pitch = .07, zoom = 1;
  let tool = 'rotate';
  let task = 0, lastDraw = 0;
  let pixelCount = 1000;
  let layoutGeneration = 0;
  let displayed = new Uint8Array(pixelCount * 3);
  let previous, gestureDistance, stroke = false;
  const pointers = new Map();

  function layout(data) {
    if (!Array.isArray(data) || data.length !== pixelCount ||
      data.some(point => !Array.isArray(point) || point.length !== 3 || point.some(value => !Number.isFinite(value)))) return;
    const centerX = data.reduce((total, [x]) => total + x, 0) / data.length;
    const centerZ = data.reduce((total, [, , z]) => total + z, 0) / data.length;
    // Circuit Pulse follows the measured bounds used by the Pi's height_angles.
    const xs = data.map(([x]) => x), zs = data.map(([, , z]) => z);
    const axisX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const axisZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    const ys = data.map(([, y]) => y);
    const min = Math.min(...ys), span = Math.max(...ys) - min;
    if (!span) return false;
    model = data.map(([x, y, z], id) => {
      const dx = (x - centerX) / span, dz = (z - centerZ) / span;
      const height = (y - min) / span;
      return { id, x: dx, y: height - .5, z: dz, height, phase: Math.atan2(dz, dx), azimuth: Math.atan2(z - axisZ, x - axisX) };
    });
    project();
    refresh();
    return true;
  }

  function setPixelCount(count) {
    const generation = ++layoutGeneration;
    pixelCount = count;
    displayed = new Uint8Array(count * 3);
    actual = undefined;
    model = undefined;
    projected = [];
    if (count === 1000) {
      mapRequest.then(data => { if (generation === layoutGeneration) layout(data); });
    } else {
      const points = Array.from({ length: count }, (_, index) => {
        const height = index / Math.max(1, count - 1);
        const radius = 29 + 340 * (1 - height);
        const angle = index * TAU / 13;
        return [radius * Math.cos(angle), height * 720, radius * Math.sin(angle)];
      });
      layout(points);
    }
    refresh();
  }

  function project() {
    if (!model || !w || !h) return;
    const scale = Math.min(h * .78, w * 1.28) * zoom;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tilt = Math.sin(pitch), upright = Math.cos(pitch);
    projected = model.map(point => {
      const { x, y, z } = point;
      const side = x * sin + z * cos;
      const depth = side * upright + y * tilt;
      const perspective = 1 / (1 - .45 * depth);
      return { ...point, side, depth, perspective,
        px: w * .5 + (x * cos - z * sin) * scale * perspective,
        py: h * .47 - (y * upright - side * tilt) * scale * perspective };
    }).sort((a, b) => a.depth - b.depth);
  }

  function simulate(point, t) {
    if (!colors.length || !effect || effect.script === 'stop' || effect.script === 'paint') return [0, 0, 0];
    if (customPreview) return customPreview(point, effect.preview ? Math.max(0, t - effectStarted) : t, colors, pixelCount);
    const { id, phase, height } = point;
    let color = id % colors.length;
    let level = .39;
    if (effect.script === 'aurora_curtain') {
      const wave = Math.sin(phase * 2 + height * 12 - t * 1.15);
      color = wave > .3 ? 0 : wave > -.12 ? 2 : wave > -.6 ? 3 : 1;
      level = .045 + .58 * Math.abs(wave) ** 3;
    } else if (effect.script === 'comet_trails') {
      const wave = Math.sin(phase + height * 13 + t * 1.65);
      const streak = Math.abs(wave) ** 10;
      color = wave > 0 ? (streak > .7 ? 2 : 0) : (streak > .7 ? 3 : 1);
      level = .023 + .58 * streak;
    } else if (!effect.palette && !effect.rgb && !effect.flashing) {
      color = Math.floor((2 + height * 3 + phase / TAU + t * .27) * colors.length) % colors.length;
    }
    return colors[color].map(channel => channel * level);
  }

  function render(now) {
    if (!w || !h || document.hidden || canvas.closest('[hidden]')) return;
    ctx.clearRect(0, 0, w, h);
    if (!projected.length) return;
    const scale = Math.min(h * .78, w * 1.28) * zoom;
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#51766140';
    ctx.beginPath();
    ctx.ellipse(w * .5, h * .47 + scale * .47 * Math.cos(pitch), scale * .31, scale * .061, 0, 0, TAU);
    ctx.stroke();

    const t = reduceMotion.matches ? 0 : now / 1000;
    const stage = effect?.selection;
    const data = actual?.sample ? actual.sample(now) : actual || displayed;
    for (const point of projected) {
      const k = point.id * 3;
      if (!actual) displayed.set(simulate(point, t), k);
      const red = data[k], green = data[k + 1], blue = data[k + 2];
      const power = Math.max(red, green, blue);
      const countdown = effect?.script === 'countdown';
      const radius = (countdown ? 2.05 : stage ? Math.max(1.35, scale/110) : callbacks.dark ? 1.95 : callbacks.onPaint ? 1.85 : 1.48) * point.perspective;
      ctx.beginPath();
      if (power < 2) {
        ctx.fillStyle = point.side > 0 ? '#52756345' : '#60816b23';
        ctx.arc(point.px, point.py, radius * .55, 0, TAU);
      } else {
        const gain = callbacks.dark || countdown || stage ? Math.min(8, 255 / power) : Math.min(4, 220 / power);
        const rgb = [red, green, blue].map(channel => Math.round(channel * gain));
        const alpha = stage ? (point.side > 0 ? .99 : .29) * Math.min(1, Math.sqrt(power / 56)) : countdown ? (point.side > 0 ? .98 : .1) * Math.min(1, Math.sqrt(power / 44)) :
          Math.min(.99, .24 + Math.sqrt(power / 145) * (point.side > 0 ? .84 : .59));
        if ((callbacks.dark || stage) && power > 10) {
          ctx.fillStyle = 'rgba(' + rgb.join(',') + ',' + alpha * .16 + ')';
          ctx.arc(point.px, point.py, radius * 2.25, 0, TAU);
          ctx.fill();
          ctx.beginPath();
        }
        ctx.fillStyle = 'rgba(' + rgb.join(',') + ',' + alpha + ')';
        ctx.arc(point.px, point.py, radius * (power > 68 ? 1.24 : 1), 0, TAU);
      }
      ctx.fill();
    }
  }

  function update(now) {
    task = 0;
    if (actual?.sample || now - lastDraw > 28) {
      render(now);
      lastDraw = now;
    }
    scheduleAnimation();
  }

  function scheduleAnimation() {
    const live = actual?.sample && performance.now() < actual.end;
    const simulated = !actual && effect && !effect.flashing && !effect.palette && (!effect.rgb || effect.preview) &&
      effect.script !== 'stop' && effect.script !== 'paint';
    if ((live || simulated) && !reduceMotion.matches &&
      !document.hidden && !canvas.closest('[hidden]')) task = requestAnimationFrame(update);
  }

  function refresh() {
    cancelAnimationFrame(task);
    task = 0;
    lastDraw = performance.now();
    render(lastDraw);
    scheduleAnimation();
  }

  function resize([{ contentRect: rect }]) {
    if (!rect.width || !rect.height) return;
    w = rect.width; h = rect.height;
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    project();
    refresh();
  }

  function transform(x, y, scale = zoom) {
    yaw += x;
    pitch = Math.max(-.55, Math.min(.55, pitch + y));
    zoom = Math.max(.75, Math.min(2.8, scale));
    project();
    refresh();
  }

  function position(event) {
    const { left, top } = canvas.getBoundingClientRect();
    return [event.clientX - left, event.clientY - top];
  }

  function paint(start, end) {
    const [x, y] = start;
    const dx = end[0] - x, dy = end[1] - y, length = dx * dx + dy * dy;
    const radius = callbacks.brushSize() * .5;
    const hits = [];
    for (const { id, px, py, side } of projected) {
      // Test against the current orbit's trunk plane, so strokes cannot reach the far side.
      if (side < 0) continue;
      const along = length ? Math.max(0, Math.min(1, ((px - x) * dx + (py - y) * dy) / length)) : 0;
      if (Math.hypot(px - x - along * dx, py - y - along * dy) <= radius) hits.push(id);
    }
    if (hits.length) callbacks.onPaint(hits);
  }

  function finishStroke() {
    if (stroke) callbacks.onStrokeEnd();
    stroke = false;
  }

  if (callbacks.onPaint || callbacks.rotate) {
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const local = position(event);
      pointers.set(event.pointerId, local);
      canvas.setPointerCapture(event.pointerId);
      previous = local;
      if (pointers.size === 1 && tool === 'paint') {
        stroke = true;
        callbacks.onStrokeStart();
        paint(local, local);
      } else if (pointers.size === 2) {
        finishStroke();
        const [a, b] = pointers.values();
        gestureDistance = Math.hypot(a[0] - b[0], a[1] - b[1]);
      }
    });
    canvas.addEventListener('pointermove', event => {
      if (!pointers.has(event.pointerId)) return;
      const local = position(event);
      pointers.set(event.pointerId, local);
      if (pointers.size === 2) {
        const [a, b] = pointers.values();
        const next = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gestureDistance > 0) transform(0, 0, zoom * next / gestureDistance);
        gestureDistance = next;
      } else if (stroke) {
        paint(previous, local);
      } else if (tool === 'rotate') {
        transform((local[0] - previous[0]) * .011, (local[1] - previous[1]) * .007);
      }
      previous = local;
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, event => {
        if (!pointers.delete(event.pointerId)) return;
        finishStroke();
        previous = pointers.values().next().value;
      });
    }
    canvas.addEventListener('keydown', event => {
      const move = { ArrowLeft: [-.18, 0], ArrowRight: [.18, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] }[event.key];
      if (!move && !['+', '-', '='].includes(event.key)) return;
      event.preventDefault();
      if (move) transform(...move);
      else transform(0, 0, zoom * (event.key === '-' ? .9 : 1.12));
    });
  }

  new ResizeObserver(resize).observe(canvas);
  reduceMotion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  return {
    setPixelCount,
    setLayout: data => {
      if (!layout(data)) return false;
      layoutGeneration++;
      return true;
    },
    setEffect(next) {
      if (effect === next) return;
      if (!callbacks.onPaint && !callbacks.rotate && (next.script === 'countdown' || effect?.script === 'countdown')) {
        yaw = next.script === 'countdown' ? 0 : -.24;
        pitch = next.script === 'countdown' ? 0 : .07;
        project();
      }
      effect = next;
      effectStarted = performance.now() / 1000;
      customPreview = next.preview || alienPreviews.get(next.script) || spatialPreviews.get(next.script) || adventPreviews.get(next.script);
      colors = swatches(next).map(color => parseColor(color));
      refresh();
    },
    setFrame: frame => { actual = frame; refresh(); },
    getModel: () => model,
    getFrame: () => (actual?.sample ? actual.sample(performance.now()) : actual || displayed).slice(),
    setTool: next => { finishStroke(); tool = next; },
    resetView: () => { yaw = -.24; pitch = .07; zoom = 1; project(); refresh(); }
  };
}
