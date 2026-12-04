import { media } from './marvel-data.js';

let layout;
const seconds = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

async function fetchAsset(path, type) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Telemetry unavailable');
  return response[type]();
}

function make(tag, css, text) {
  const node = document.createElement(tag);
  if (css) node.className = css;
  if (text !== undefined) node.textContent = text;
  return node;
}

function project(points) {
  const angle = .35;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return points.map(([x, y, z], index) => {
    const depth = x * sin + z * cos;
    const scale = 1 / (1 - depth * .24);
    return { index, depth, scale, x: 180 + (x * cos - z * sin) * 135 * scale, y: 180 - y * 153 + depth * 17 };
  }).sort((a, b) => a.depth - b.depth);
}

export function telemetry(subject, description) {
  const panel = make('section', 'shield-telemetry');
  const label = make('header', 'shield-telemetry-heading');
  label.append(make('h4', '', 'Energy telemetry'), make('span', 'shield-code', 'Spatial reconstruction'));
  const content = make('div', 'shield-telemetry-body');
  const surface = make('div', 'shield-vector-surface');
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 196;
  canvas.setAttribute('aria-label', 'Spatial playback of ' + subject.name + ' on the mapped tree');
  const details = make('div', 'shield-telemetry-data');
  const palette = make('ul', 'shield-palette');
  const colors = subject.colors;
  for (const [index, hex] of colors.entries()) {
    const chip = make('li');
    const swatch = make('span', 'shield-sample');
    swatch.style.backgroundColor = '#' + hex;
    chip.append(swatch, make('span', '', ['Field', 'Signature', 'Emission'][index]), make('code', '', '#' + hex.toUpperCase()));
    palette.append(chip);
  }

  const transport = make('div', 'shield-transport');
  const playback = make('button', 'shield-button shield-vector-play', 'Pause');
  playback.type = 'button';
  playback.disabled = true;
  playback.setAttribute('aria-label', 'Pause telemetry');
  const progress = make('input');
  progress.type = 'range';
  progress.setAttribute('aria-label', 'Telemetry playback position');
  progress.min = '0';
  progress.value = '0';
  progress.disabled = true;
  const timing = make('span', 'shield-code', 'Loading');
  transport.append(playback, progress, timing);
  surface.append(canvas, transport);
  details.append(make('p', '', description), palette);
  content.append(surface, details);
  panel.append(label, content);

  if (!layout) layout = fetchAsset(media('telemetry-layout', '.json'), 'json').catch(error => {
    layout = undefined;
    throw error;
  });
  Promise.all([layout, fetchAsset(media(subject.script, '.telemetry'), 'arrayBuffer')]).then(([{ fps, points }, buffer]) => {
    if (!canvas.isConnected) return;
    const samples = project(points);
    const data = new Uint8Array(buffer);
    const frameSize = points.length * 3;
    const count = data.length / frameSize;
    if (!Number.isInteger(count) || !count) throw Error('Invalid telemetry frames');
    const ctx = canvas.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = reduce.matches ? Math.floor(count / 3) : 0;
    let started = 0;
    let playing = !reduce.matches;
    let handle;
    let step = -1;
    playback.disabled = progress.disabled = false;
    progress.max = String(count - 1);
    timing.textContent = seconds.format(count / fps) + ' s';

    function draw(next) {
      progress.value = String(next);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const offset = next * frameSize;
      for (const p of samples) {
        const color = offset + p.index * 3;
        const r = data[color], g = data[color + 1], b = data[color + 2];
        const max = Math.max(r, g, b);
        const chroma = max ? 255 / max : 0;
        const intensity = Math.min(1, Math.pow(max / 71, .67));
        const red = Math.round(r * chroma), green = Math.round(g * chroma), blue = Math.round(b * chroma);
        ctx.beginPath();
        ctx.fillStyle = 'rgba(38,93,108,.42)';
        ctx.arc(p.x, p.y, .7 * p.scale, 0, 2 * Math.PI);
        ctx.fill();
        if (!intensity) continue;
        ctx.beginPath();
        ctx.fillStyle = `rgba(${red},${green},${blue},${intensity * .18})`;
        ctx.arc(p.x, p.y, p.scale * (2.8 + 2.15 * intensity), 0, 2 * Math.PI);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = `rgba(${red},${green},${blue},${intensity})`;
        ctx.arc(p.x, p.y, p.scale * (1.05 + intensity * 1.28), 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    function tick(now) {
      if (!playing || !canvas.isConnected) return;
      if (!started) started = now;
      const cursor = (frame + Math.floor((now - started) * fps / 1000)) % count;
      if (cursor !== step) draw(step = cursor);
      handle = requestAnimationFrame(tick);
    }
    function setPlaying(next) {
      playing = next;
      playback.textContent = playing ? 'Pause' : 'Play';
      playback.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' telemetry');
      cancelAnimationFrame(handle);
      started = 0;
      if (playing) handle = requestAnimationFrame(tick);
    }
    playback.addEventListener('click', () => {
      frame = Number(progress.value);
      setPlaying(!playing);
    });
    progress.addEventListener('input', () => {
      frame = Number(progress.value);
      started = 0;
      draw(step = frame);
    });
    draw(step = frame);
    setPlaying(playing);
  }).catch(() => { timing.textContent = 'Unavailable'; });
  return panel;
}
