import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterglow, performances, programme, sceneAt, stagePoint, rgbAt } from '../js/performances.js';
import { performanceEffect } from '../js/show-player.js';

const map = JSON.parse(readFileSync(new URL('../assets/led-preview.json',import.meta.url)));
const mean = i => map.reduce((sum,p)=>sum+p[i],0)/map.length;
const x0=mean(0), z0=mean(2), ys=map.map(p=>p[1]);
const y0=Math.min(...ys), span=Math.max(...ys)-y0;
const points=map.map(([x,y,z],id)=>({id,x:(x-x0)/span,z:(z-z0)/span,height:(y-y0)/span}));

test('each scene matches the preview, stays within the 28% limit and lights every side',()=>{
  for (const show of performances) {
    for (const [start,title] of show.acts) {
      const player=performanceEffect(show.script,start);
      const scene=sceneAt(show,start+3);
      const lit=[0,0,0,0];
      assert.equal(scene.title,title);
      for (const point of points) {
        const p=stagePoint(point);
        const rgb=rgbAt(scene,p);
        assert.deepEqual(player.preview(point,3),rgb);
        assert.ok(rgb.every(v=>Number.isInteger(v) && v>=0 && v<=71));
        if (Math.max(...rgb)>11) lit[Number(p.x>0)+2*Number(p.z>0)]++;
      }
      assert.ok(Math.min(...lit)>3,title+' '+lit);
    }
  }
});

test('a performance settles into afterglow while the tour advances and wraps',()=>{
  let offset=0;
  for (const show of performances) {
    for (const [start,title] of show.acts) {
      const scene=sceneAt(programme,offset+start);
      assert.equal(scene.show,show);
      assert.equal(scene.title,title);
    }
    assert.equal(sceneAt(show,show.duration+999).title,'Afterglow');
    for (const p of points.slice(0,80).map(stagePoint)) {
      assert.deepEqual(rgbAt(sceneAt(show,show.duration+3),p),
        rgbAt(sceneAt(show,show.duration+3+afterglow),p));
    }
    offset+=show.duration+afterglow;
  }
  assert.equal(offset,programme.duration);
  assert.equal(sceneAt(programme,offset).show,performances[0]);
});
