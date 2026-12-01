import { swatches } from './effects.js';

const TAU = 2 * Math.PI;
const angle = -.19;

export function initTreePreview(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return () => {};
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let points = [];
  let effect;
  let frame;
  let lastDraw = 0;
  let width = 0;
  let height = 0;
  let sprites = [];

  function resize() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(0);
  }

  function sprite(hex) {
    const light = document.createElement('canvas');
    light.width = light.height = 32;
    const paint = light.getContext('2d');
    const halo = paint.createRadialGradient(16, 16, 0, 16, 16, 16);
    halo.addColorStop(0, '#fffdeb');
    halo.addColorStop(.14, '#' + hex);
    halo.addColorStop(.4, '#' + hex + '50');
    halo.addColorStop(1, '#' + hex + '00');
    paint.fillStyle = halo;
    paint.fillRect(0, 0, 32, 32);
    return light;
  }

  function draw(t) {
    if (!width || !height || !effect) return;
    context.clearRect(0, 0, width, height);
    if (!points.length) return;

    const cx = width * (width > 290 ? .51 : .47);
    const top = height * .085;
    const treeHeight = Math.min(height * .79, width * 1.38);
    const base = top + treeHeight;
    const treeWidth = treeHeight * .79;
    const off = effect.script === 'stop';
    const spatial = effect.kind === 'spatial' || (!effect.palette && !effect.rgb && effect.day);
    const moving = spatial && !reduceMotion.matches;
    const bins = sprites.length;
    context.strokeStyle = off ? '#9eb6a818' : '#a2dfb535';
    context.lineWidth = 1;
    for (const ring of [1, .81]) {
      context.beginPath();
      context.ellipse(cx, base, treeWidth * .53 * ring, treeHeight * .066 * ring, 0, 0, TAU);
      context.stroke();
    }

    for (const point of points) {
      const { x, y, depth, id, phase } = point;
      let color = id % bins;
      let light = .33 + .67 * depth;

      if (effect.script === 'aurora_curtain') {
        const wave = Math.sin(phase * 2 + y * 12 - t * 1.15);
        color = wave > .3 ? 0 : wave > -.12 ? 2 : wave > -.6 ? 3 : 1;
        light *= .14 + .86 * Math.abs(wave) ** 2;
      } else if (effect.script === 'comet_trails') {
        const twist = Math.sin(phase + y * 13 + t * 1.65);
        const streak = Math.abs(twist) ** 10;
        color = twist > 0 ? (streak > .7 ? 2 : 0) : (streak > .7 ? 3 : 1);
        light *= .13 + .87 * streak;
      } else if (spatial) {
        color = Math.floor((y * 3 + phase / TAU + t * .35 + 2) * bins) % bins;
      }

      const px = cx + x * treeWidth;
      const py = top + (1 - y) * treeHeight + (depth - .5) * 3;
      if (off) {
        context.fillStyle = '#a4bdab29';
        context.fillRect(px, py, 1.15, 1.15);
        continue;
      }
      const size = (id % 9 === 0 ? 12 : 6.4) * (.72 + .4 * depth);
      context.globalAlpha = Math.min(1, light * (moving ? .88 + .12 * Math.sin(id * 2.4 + t * 2) : .95));
      context.drawImage(sprites[color], px - size / 2, py - size / 2, size, size);
    }
    context.globalAlpha = 1;
  }

  function animate(now) {
    if (now - lastDraw >= 42) {
      draw(now / 1000);
      lastDraw = now;
    }
    frame = requestAnimationFrame(animate);
  }

  function updateMotion() {
    cancelAnimationFrame(frame);
    draw(0);
    if (effect && effect.script !== 'stop' && !effect.palette && !effect.rgb && !effect.flashing
      && !reduceMotion.matches && !document.hidden && !canvas.closest('[hidden]')) {
      frame = requestAnimationFrame(animate);
    }
  }

  fetch('./assets/led-preview.json').then(response => {
    if (!response.ok) throw new Error('LED map unavailable');
    return response.json();
  }).then(data => {
    const ys = data.map(([, y]) => y);
    const minY = Math.min(...ys);
    const yRange = Math.max(...ys) - minY;
    const centerX = data.reduce((total, [x]) => total + x, 0) / data.length;
    const centerZ = data.reduce((total, [, , z]) => total + z, 0) / data.length;
    const maxRadius = Math.max(...data.map(([x, , z]) => Math.hypot(x - centerX, z - centerZ)));
    points = data.map(([x, y, z], id) => {
      const dx = x - centerX;
      const dz = z - centerZ;
      return {
        id, y: (y - minY) / yRange, phase: Math.atan2(dz, dx),
        x: (dx * Math.cos(angle) - dz * Math.sin(angle)) / maxRadius / 2,
        depth: .5 + (dx * Math.sin(angle) + dz * Math.cos(angle)) / maxRadius / 2
      };
    }).sort((a, b) => a.depth - b.depth);
    resize();
  }).catch(() => {
    canvas.nextElementSibling.textContent = 'LED preview unavailable';
  });

  new ResizeObserver(resize).observe(canvas);
  reduceMotion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', updateMotion);

  return nextEffect => {
    if (effect !== nextEffect) {
      effect = nextEffect;
      sprites = swatches(effect).map(sprite);
    }
    updateMotion();
  };
}
