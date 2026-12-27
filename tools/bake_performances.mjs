// node tools/bake_performances.mjs assets/led-preview.json /tmp/performances.rgb
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { afterglow, performances, programme, rgbAt, sceneAt, stagePoint } from '../js/performances.js';

const [map, output] = process.argv.slice(2);
const points = JSON.parse(fs.readFileSync(map));
if (!points.length || !points.every(pt => pt.length===3 && pt.every(Number.isFinite))) throw Error('Invalid LED coordinates');
const mean = i => points.reduce((sum, p)=>sum+p[i],0)/points.length;
const x0 = mean(0), z0 = mean(2);
const ys = points.map(p=>p[1]), y0 = Math.min(...ys), span = Math.max(...ys)-y0;
if (!span) throw Error('Missing height range');
const model = points.map(([x,y,z],id)=>stagePoint({id,x:(x-x0)/span,z:(z-z0)/span,height:(y-y0)/span}));
const fps = model.length>=750 ? 22 : 30;
const frame = Buffer.alloc(model.length*3);
const index = {pixels:model.length, fps, tracks:{}};
const sha = createHash('sha256');
const fd = fs.openSync(output+'.tmp','w');
try {
  fs.writeSync(fd,Buffer.alloc(32));
  let offset = 0;
  for (const show of performances) {
    const count = (show.duration+afterglow)*fps;
    index.tracks[show.script] = [offset,count,show.duration*fps];
    for (let n=0; n<count; n++) {
      const scene = sceneAt(show,n/fps);
      for (let i=0; i<model.length; i++) {
        const rgb = rgbAt(scene,model[i]);
        if (!rgb.every(Number.isFinite)) throw Error(show.name+' invalid frame '+n);
        frame.set(rgb,i*3);
      }
      sha.update(frame);
      fs.writeSync(fd,frame);
    }
    console.log(show.name,count,'frames');
    offset += count;
  }
  index.tracks[programme.script] = [0,offset,0];
  const key = sha.digest();
  index.key = key.toString('hex');
  fs.writeSync(fd,key,0,key.length,0);
} finally { fs.closeSync(fd); }
fs.renameSync(output+'.tmp',output);
fs.writeFileSync(output+'.json',JSON.stringify(index)+'\n');
