import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cue, nextMidnight, displayTime } from '../js/countdown.js';
import { show, showPixel } from '../js/countdown-show.js';
import { liveFrames } from '../js/live-frames.js';

test('Pacific midnight is independent of browser timezone and reconnects during the show', () => {
  const midnight = Date.parse('2027-01-01T08:00:00Z');
  for (const dt of [-99999999,-3600000,-1,0,70000]) assert.equal(nextMidnight(midnight + dt), midnight/1000);
  assert.equal(nextMidnight(midnight + 24*3600000), Date.parse('2028-01-01T08:00:00Z')/1000);
  assert.equal(cue(-300.001),'Midnight aurora');
  assert.equal(cue(-300),'Clock tower');
  assert.equal(cue(-60),'Final minute');
  for (let n=60;n>0;n--) {
    assert.equal(displayTime(-n),String(n));
    assert.equal(displayTime(-n+.999),String(n));
  }
  assert.equal(displayTime(0),'0');
  assert.equal(cue(0),'Happy New Year!');
  assert.equal(cue(90),'Afterparty');
});

test('all 60 LED numerals are distinct on Olympia and every act respects the brightness limit', () => {
  const scan = JSON.parse(readFileSync(new URL('../assets/led-preview.json',import.meta.url)));
  const model = scan.map(([x,y,z],id)=>({id,x:(x-620)/674,z:(z-655)/674,height:y/674,azimuth:Math.atan2(z-655,x-620)}));
  const digits = new Set();
  for(let n=60;n>0;n--){
    const lit = model.filter(p=>p.height>.12 && p.height<.64 && p.z>0 && Math.max(...showPixel(p,-n))>40);
    assert.ok(lit.length>15,n);
    digits.add(lit.map(p=>p.id).join(','));
  }
  assert.equal(digits.size,60);
  for (const t of [-320,-301,-300,-179,-75,-60,-1,0,2,6,15,30,49,57,77,84,89,90,101]) {
    const frame = model.flatMap(p=>showPixel(p,t));
    assert.ok(frame.every(c=>Number.isInteger(c)&&c>=0&&c<=71));
    assert.ok(Math.max(...frame)>45);
  }
  for(const p of model) {
    assert.deepEqual(showPixel(p,90),showPixel(p,90+show.party));
    assert.deepEqual(showPixel(p,-320),showPixel(p,-320-show.day));
  }
});

test('latency compensation never blends the midnight frame into the previous second', () => {
  const packet=Buffer.alloc(29), zero=Date.parse('2027-01-01T08:00Z');
  packet.write('RGB1');
  packet.writeUInt32BE(22,4);
  packet.writeUInt32BE(100,8);
  packet.writeDoubleBE(zero/1000*22-1,12);
  packet.set([0,0,0,70,60,40,70,60,40],20);
  const window=liveFrames(packet,3,undefined,900,990,zero-1000);
  assert.equal(window.sample(999.99)[0],0);
  assert.equal(window.sample(1000.01)[0],70);
});
