// node tools/bake_countdown.mjs assets/led-preview.json /tmp/countdown.rgb
import fs from 'node:fs';
import { showPixel, show } from '../js/countdown-show.js';

const [, , map, output] = process.argv;
const points = JSON.parse(fs.readFileSync(map));
if (!points.length || !points.every(pt => pt.length === 3 && pt.every(Number.isFinite))) throw Error('Expected an array of LED coordinates');
const bounds = [0, 1, 2].map(k => {
  const values = points.map(p => p[k]);
  return [Math.min(...values), Math.max(...values)];
});
const [[x0,x1],[y0,y1],[z0,z1]] = bounds;
const centerX = points.reduce((sum, [x]) => sum + x, 0) / points.length;
const centerZ = points.reduce((sum, [, , z]) => sum + z, 0) / points.length;
const model = points.map(([x,y,z], id) => ({
  id, x: (x-centerX)/(y1-y0), z: (z-centerZ)/(y1-y0), height: (y-y0)/(y1-y0), azimuth: Math.atan2(z-(z0+z1)/2, x-(x0+x1)/2),
}));
const fps = model.length >= 750 ? 22 : 30;
const frame = Buffer.alloc(model.length * 3);
const fd = fs.openSync(output + '.tmp', 'w');
try {
  for (let tick = -(show.build + show.day) * fps; tick < (show.finale + show.party) * fps; tick++) {
    for (const p of model) frame.set(showPixel(p, tick / fps), p.id * 3);
    fs.writeSync(fd, frame);
  }
} finally { fs.closeSync(fd); }
fs.renameSync(output + '.tmp', output);
console.log(model.length, 'pixels at', fps, 'FPS,', fs.statSync(output).size, 'bytes');
