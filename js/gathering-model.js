import { crystals } from './gathering-design.js';

const metal = [[152, 160, 169], [64, 66, 76], [129, 91, 61], [175, 124, 65], [112, 136, 134]];
const charcoal = [43, 46, 52];
const copper = [184, 103, 55];
const band = (y, radius) => ({ y, radius });
const profiles = [
  [band(.03,.24),band(.09,.28),band(.18,.285),band(.22,.235),band(.43,.26),band(.5,.285),band(.58,.28)],
  [band(.03,.23),band(.1,.29),band(.47,.285),band(.59,.235)],
  [band(.03,.22),band(.09,.255),band(.44,.255),band(.5,.22)],
  [band(.02,.24),band(.14,.265),band(.74,.265),band(.83,.24)],
  [band(.02,.255),band(.13,.29),band(.29,.29),band(.34,.19)],
];
const offsets = [.79, .18, -.32, -1.15, -1.49];
const tau = Math.PI * 2;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const hex = value => value.map(channel => Math.round(clamp(channel, 0, 255))).join(' ');

function turnedPart(faces, profile, origin, style, material, ridges, phase = 0) {
  const slices = style === 1 || style === 3 ? 16 : 30;
  const rows = profile.map(({ y, radius }) => Array.from({ length: slices }, (_, i) => {
    const angle = tau * i / slices + phase;
    const ribs = ridges && i % 3 === 0 ? .90 : 1;
    const lip = style === 1 ? 1 + .07 * Math.cos(angle * 4) : 1 + (style === 2 ? .041 * Math.sin(angle * 3 + y * 4) : 0);
    return [origin[0] + radius * ribs * lip * Math.cos(angle), origin[1] + y, origin[2] + radius * ribs * lip * Math.sin(angle)];
  }));
  for (let row = 1; row < rows.length; row++) for (let i = 0; i < slices; i++) {
    const j = (i + 1) % slices;
    const finish = ridges && (i % 3 === 0 || (style === 4 && row % 4 === 0)) ? charcoal : material;
    faces.push({ vertices: [rows[row-1][i],rows[row][i],rows[row][j],rows[row-1][j]], material: finish });
  }
  faces.push({ vertices: rows.at(-1).slice().reverse(), material }, { vertices: rows[0], material: charcoal });
}

function contactPlate(faces, x, y, color, back = false) {
  const z = back ? -.26 : .26;
  const base = [[x-.125,y-.12,z],[x+.125,y-.12,z],[x+.12,y+.15,z],[x-.12,y+.15,z]];
  const raised = base.map(([x, y, z]) => [x * .96, y, z * 1.27]);
  for (let i = 0; i < 4; i++) faces.push({vertices: [base[i],base[(i+1)%4],raised[(i+1)%4],raised[i]], material: charcoal});
  faces.push({vertices: raised, material: color});
  const slit = [[x-.053,y-.01,z*1.32],[x+.053,y-.01,z*1.32],[x+.049,y+.065,z*1.32],[x-.049,y+.065,z*1.32]];
  faces.push({vertices: slit, material: [255,184,85], lit: true});
}

function build(config, screen, preview) {
  const faces = [], beams = [], exploded = screen === 'assembly';
  const { blade, parts, secondaryParts, settings, secondarySettings } = config;
  const showConfiguration = ['blade', 'review', 'wield', 'display', 'duel', 'gallery', 'force'].includes(screen);
  for (const side of config.blade === 'dual' && showConfiguration ? [0, 1] : [0]) {
    const components = side ? secondaryParts : parts;
    const base = config.blade === 'dual' && showConfiguration ? (side ? .44 : -.46) : 0;
    for (let index = 0; index < profiles.length; index++) {
      const style = exploded && preview.part === index && preview.pending !== undefined ? preview.pending : components[index];
      const cosmetic = index === 3 ? metal[components[6]].map(channel => channel * .56) : metal[style].map((channel, i) => .8 * channel + .2 * metal[components[6]][i]);
      const space = exploded ? (2 - index) * (preview.installed.has(index) ? .08 : .19) : 0;
      const selected = exploded && index === Math.min(preview.part, 4);
      const origin = [base + (selected ? .34 : 0), offsets[index] + space, 0];
      const profile = [...profiles[index]];
      if (index === 3) {
        profile.splice(2, 0, ...Array.from({length: 12}, (_, i) => band(.17 + i * .045, i % 2 ? .252 : .285)));
      }
      if (index === 0 && style === 4) profile.splice(4, 0, band(.29,.32),band(.36,.29));
      turnedPart(faces, profile, origin, style, cosmetic, [1, 3].includes(index), .12 * style);
      if (index === 2) contactPlate(faces, origin[0], origin[1] + .26, metal[components[7]]);
      if ([0, 4].includes(index)) turnedPart(faces, [band(0,.25),band(.035,.265),band(.072,.24)],
        [origin[0], origin[1] + (index === 0 ? .48 : .045), 0], style, components[7] === 4 ? copper : metal[components[7]], false);
    }
    const power = side ? secondarySettings : settings;
    const crystal = side ? config.secondary : config.crystal;
    const length = (blade === 'shoto' ? 1.66 : 2.74) + power.length * 2.6;
    if (showConfiguration) {
      turnedPart(faces, [band(0,.237),band(.044,.219),band(.081,.143)], [base,1.35,0], parts[0], charcoal, false);
      beams.push({start:[base,1.432,0],end:[base,1.432 + length,0],crystal,width:power.width});
    }
    if (showConfiguration && blade === 'double') {
      turnedPart(faces, [band(0,.143),band(.042,.22),band(.08,.237)], [0,-1.55,0], parts[4], charcoal, false);
      beams.push({start:[0,-1.551,0],end:[0,-1.551-length*.86,0],crystal:config.secondary,width:power.width});
    }
    if (showConfiguration && blade === 'crossguard') for (const sign of [-1,1]) {
      const nozzle = [], along = ([x,y,z]) => [sign*(.18 + y*.97 + x*.24), .94 + y*.24 - x*.97, z];
      turnedPart(nozzle,[band(0,.145),band(.20,.145),band(.26,.103)],[0,0,0],parts[0],metal[parts[0]],false);
      for (const face of nozzle) faces.push({ ...face, vertices: face.vertices.map(along) });
      beams.push({start:along([0,.261,0]),end:along([0,1.01,0]),crystal,width:power.width*.65});
    }
  }
  return {faces, beams};
}

export function saberModel(canvas) {
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let assembly, signature, target, width = 0, height = 0, dpr = 1;
  let task = 0, last = 0, yaw = .54, pitch = -.12, heldRoll = 0, blade = 0;
  let strikeStart = -Infinity, strikeVector = [1, 0, 0], strength = 0, trail = [];

  function queue() { if (!task && target && width && height) task = requestAnimationFrame(draw); }
  new ResizeObserver(([entry]) => {
    const bounds = entry.contentRect;
    width = bounds.width; height = bounds.height; dpr = Math.min(2, devicePixelRatio || 1);
    if (!width || !height) return;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    queue();
  }).observe(canvas);

  function draw(now) {
    task = 0;
    if (!target || !width || !height || document.hidden) return;
    const dt = Math.min(42, now-last || 16);
    last = now;
    const staticPose = reduced.matches || target.reduced;
    const smooth = staticPose ? 1 : 1 - Math.exp(-dt/37);
    const wantedBlade = target.visible ? 1 : 0;
    yaw += (target.yaw - yaw) * smooth;
    pitch += (target.pitch - pitch) * smooth;
    heldRoll += (target.roll - heldRoll) * smooth;
    blade += (wantedBlade - blade) * (staticPose ? 1 : 1 - Math.exp(-dt/76));
    canvas.dataset.bladeVisible = String(blade > .14 && assembly.beams.length > 0);
    const age = clamp((now-strikeStart)/305,0,1);
    const snap = staticPose ? 0 : Math.sin(age*Math.PI)**1.3 * (.70 + strength*.50);
    const tip = pitch + snap * (strikeVector[1] * .86 - strikeVector[2] * 1.06);
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(tip), sp = Math.sin(tip);
    const roll = (assembly.beams.length ? -.17 : -.06) + heldRoll - snap * strikeVector[0];
    function world([x,y,z]) {
      const dx=x*cy+z*sy, dz=z*cy-x*sy;
      const dy=y*cp-dz*sp, depth=y*sp+dz*cp;
      const reach = 1 + snap * Math.max(0,strikeVector[2])*.15;
      return [(dx*Math.cos(roll)-dy*Math.sin(roll))*reach,(dx*Math.sin(roll)+dy*Math.cos(roll))*reach,depth];
    }
    const all = assembly.faces.flatMap(face => face.vertices);
    if (target.visible || blade > .05) for (const beam of assembly.beams) all.push(beam.start,beam.end);
    const projected = all.map(point => {
      const [x,y,z] = world(point);
      const perspective = 14/(14-z);
      return [x*perspective,y*perspective];
    });
    const xmin=Math.min(...projected.map(point=>point[0])), xmax=Math.max(...projected.map(point=>point[0]));
    const ymin=Math.min(...projected.map(point=>point[1])), ymax=Math.max(...projected.map(point=>point[1]));
    const scale = Math.min(width*.73/(xmax-xmin||1),height*.81/(ymax-ymin||1));
    const screen = ([x,y,z]) => {
      const p=14/(14-z);
      return [width*.5+(x*p-(xmax+xmin)*.5)*scale,height*.48-(y*p-(ymax+ymin)*.5)*scale];
    };
    ctx.setTransform(dpr,0,0,dpr,0,0); ctx.clearRect(0,0,width,height);
    const rays = blade < .025 ? [] : assembly.beams.map(beam => {
      const {start, end, crystal} = beam;
      return { a: screen(world(start)), b: screen(world(start.map((value,i)=>value+(end[i]-value)*blade))),
        color: '#'+crystals[crystal][1], dark: crystal === 'black', line: clamp(scale*(.055+beam.width*.08),3,12) };
    });
    const main = rays[0];
    if (!staticPose && main && age < 1) trail.push({ ...main, time: now });
    trail = trail.filter(ray => now - ray.time < 105).slice(-7);
    for (const ray of trail) {
      ctx.beginPath(); ctx.moveTo(...ray.a); ctx.lineTo(...ray.b);
      ctx.strokeStyle = ray.color; ctx.lineWidth = ray.line * 2.2; ctx.lineCap = 'round';
      ctx.globalAlpha = .20 * (1 - (now-ray.time)/105); ctx.stroke();
    }
    ctx.globalAlpha=1; ctx.shadowBlur=0;
    const faces=assembly.faces.map(({vertices,material,lit})=>{
      const points=vertices.map(world);
      const [a,b,c]=points;
      const u=b.map((value,i)=>value-a[i]),v=c.map((value,i)=>value-a[i]);
      const norm=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
      const n=Math.hypot(...norm)||1;
      const diffuse=clamp((-norm[0]*.48+norm[1]*.49+norm[2]*.65)/n,0,1);
      const specular=.37*diffuse**11;
      const light=.45+.79*diffuse+specular;
      return {points,depth:points.reduce((sum,point)=>sum+point[2],0)/points.length,color:lit?'#ffc86d':`rgb(${hex(material.map(channel=>channel*light+specular*70))})`};
    }).sort((a,b)=>a.depth-b.depth);
    for (const face of faces) {
      ctx.beginPath();
      face.points.forEach((point,i)=>{ const [x,y]=screen(point); if(i)ctx.lineTo(x,y); else ctx.moveTo(x,y); });
      ctx.closePath(); ctx.fillStyle=face.color; ctx.fill();
      ctx.strokeStyle=face.color; ctx.lineWidth=.53; ctx.stroke();
    }
    for (const { a, b, color, dark, line } of rays) {
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b);
      for (const [power, wide, shade] of [[.18,line*3,color],[.7,line*1.45,color],[1,line,dark?'#e8faff':color],[1,line*.58,dark?'#0b111b':'#fff']]) {
        ctx.globalAlpha=power*blade; ctx.strokeStyle=shade; ctx.lineWidth=wide;
        ctx.shadowColor=color; ctx.shadowBlur=wide*1.15; ctx.stroke();
      }
      ctx.globalAlpha = blade * .94; ctx.fillStyle = color; ctx.shadowBlur = line * 1.5;
      ctx.beginPath(); ctx.arc(b[0],b[1],line*.49,0,tau); ctx.fill();
      ctx.fillStyle = dark ? '#0b111b' : '#fff'; ctx.beginPath(); ctx.arc(b[0],b[1],line*.28,0,tau); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha=1;
    if (Math.abs(target.yaw-yaw)>.002 || Math.abs(target.pitch-pitch)>.002 || Math.abs(target.roll-heldRoll)>.002 || Math.abs(wantedBlade-blade)>.004 || age<1 || trail.length) queue();
  }
  return {
    update(config, screen, preview) {
      const next=JSON.stringify([config,screen,preview.part,preview.pending,[...preview.installed]]);
      if (next!==signature) { signature=next; assembly=build(config,screen,preview); }
      target={ roll: 0, ...preview }; queue();
    },
    strike(vector, power) { strikeStart=performance.now(); strikeVector=vector; strength=power; trail=[]; queue(); },
  };
}
