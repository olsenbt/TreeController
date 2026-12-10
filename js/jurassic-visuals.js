import { angle, clamp, parkMedia } from './jurassic-world.js';

const TAU = Math.PI * 2;
const wave = value => .5+.5*Math.sin(value);
const pulse = (distance, width) => Math.max(0,1-Math.abs(distance)/width)**2;
const color = (hex, amount=1) => [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)*amount);
const mix = (base, other, level) => base.map((value,i)=>value+other[i]*level);
const GOLD = [232,164,57], WHITE = [235,247,255], RED = [224,42,25], GREEN = [69,179,71], BLUE = [55,118,231];
const circuits = ['fences','cameras','lighting','comms','sensors','helipad'];
const contour = [[46,5],[57,8],[61,16],[73,20],[75,29],[80,34],[79,39],[83,45],[77,54],[77,60],[68,69],[68,77],[61,86],[55,95],[46,93],[41,87],[32,87],[29,82],[24,78],[25,72],[17,68],[18,61],[12,54],[15,44],[19,39],[16,32],[21,25],[29,21],[31,14],[37,12]];
const road = [[48,9],[56,23],[59,32],[55,39],[49,48],[53,55],[47,63],[51,72],[52,83],[55,90]];

function path(ctx,points,close=false) {
  ctx.beginPath(); points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); if(close)ctx.closePath();
}

function canvasSize(canvas) {
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
  if (!w || !h) return;
  if (canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);
  return {ctx,w,h};
}

export function islandPainter(canvas,data) {
  const terrain=document.createElement('canvas'); terrain.width=460; terrain.height=530;
  const tex=terrain.getContext('2d');
  const scaled=points=>points.map(([x,y])=>[x*4.6,y*5.3]);
  const sea=tex.createLinearGradient(0,0,450,530); sea.addColorStop(0,'#102f3e');sea.addColorStop(.6,'#163f4c');sea.addColorStop(1,'#0d2534');
  tex.fillStyle=sea;tex.fillRect(0,0,460,530);
  tex.strokeStyle='#73b7b21c';tex.lineWidth=1;
  for(let i=0;i<460;i+=23){path(tex,[[i,0],[i,530]]);tex.stroke();}
  for(let i=0;i<530;i+=23){path(tex,[[0,i],[460,i]]);tex.stroke();}
  const island=scaled(contour);
  path(tex,island,true);tex.strokeStyle='#4d8a8249';tex.lineWidth=14;tex.stroke();
  path(tex,island,true);tex.strokeStyle='#91b884';tex.lineWidth=2.3;tex.stroke();
  tex.save(); path(tex,island,true);tex.clip();
  const hills=tex.createLinearGradient(70,100,410,390);hills.addColorStop(0,'#3d7252');hills.addColorStop(.5,'#285641');hills.addColorStop(1,'#1a3f34');
  tex.fillStyle=hills;tex.fillRect(0,0,460,530);
  for(let y=20;y<530;y+=4)for(let x=30;x<460;x+=4){
    const sample=wave(x*12.9898+y*78.233)*wave(x*.081+Math.sin(y*.05)*3)+wave(x*.053+y*.089)*.55;
    tex.fillStyle=sample>.55?'rgba(137,166,99,.12)':'rgba(4,31,27,.20)';tex.fillRect(x,y,4,4);
  }
  for(let index=0;index<17;index++){
    const h=index*26;
    tex.strokeStyle=index%4===0?'#93b6874c':'#a5c48d23';tex.lineWidth=index%4===0?1.2:.7;
    const ridge=Array.from({length:46},(_,i)=>[i*10,h+28*Math.sin(i*.15+index*.31)+11*Math.cos(i*.48+index*.59)]);
    path(tex,ridge);tex.stroke();
  }
  const enclosure=data.species.map(row=>[row[13],row[14]]);
  // Voronoi-like sectors keep the illustrated map aligned with its selectable paddocks.
  for(const [index,[x,y]] of enclosure.entries()){
    let polygon=[[-30,-30],[130,-30],[130,130],[-30,130]];
    enclosure.forEach(([otherX,otherY],i)=>{
      if(i===index || !polygon.length)return;
      const mx=(x+otherX)/2,my=(y+otherY)/2,dx=otherX-x,dy=otherY-y;
      const distance=([a,b])=>(a-mx)*dx+(b-my)*dy;
      polygon=polygon.flatMap((point,j)=>{
        const next=polygon[(j+1)%polygon.length], e=distance(point),f=distance(next);
        const keep=e<=0?[point]:[];
        if((e<=0)!==(f<=0)){const ratio=e/(e-f);keep.push([point[0]+(next[0]-point[0])*ratio,point[1]+(next[1]-point[1])*ratio]);}
        return keep;
      });
    });
    path(tex,scaled(polygon),true);tex.strokeStyle='#aac89a75';tex.lineWidth=1;tex.stroke();
  }
  tex.lineJoin='round';tex.lineCap='round';
  const river=scaled([[70,29],[65,43],[68,51],[65,61],[57,67],[60,75],[54,89]]);
  path(tex,river);tex.strokeStyle='#102e35';tex.lineWidth=10;tex.stroke();tex.strokeStyle='#477f89';tex.lineWidth=5;tex.stroke();
  path(tex,scaled(road));tex.strokeStyle='#172b24';tex.lineWidth=8;tex.stroke();tex.strokeStyle='#c09269';tex.lineWidth=4;tex.stroke();
  tex.setLineDash([4,7]);tex.strokeStyle='#ebc6a0';tex.lineWidth=1;tex.stroke();tex.setLineDash([]);
  tex.restore();
  const point=(value,maximum)=>value*maximum/100;

  return (state,t) => {
    const size=canvasSize(canvas); if(!size)return;
    const {ctx,w,h}=size;
    ctx.imageSmoothingEnabled=false;ctx.drawImage(terrain,0,0,w,h);
    ctx.lineWidth=1;
    for(const [key,animal] of Object.entries(state.animals)){
      if(!Number.isFinite(animal.x))continue;
      const x=point(animal.x,w),y=point(animal.y,h),breach=state.paddocks[key]?.escaped;
      ctx.fillStyle=breach?'#ff8c65':'#9df3b2'; ctx.fillRect(x-2,y-2,4,4);
      if(breach){ctx.strokeStyle='#ff986982';ctx.beginPath();ctx.arc(x,y,6+wave(t*4)*6,0,TAU);ctx.stroke();}
    }
    const drive=state.tour && !state.tour.finished ? (state.tour.stop+clamp((state.now-state.tour.at)/12))/7 : (t*.029)%1;
    const along=drive*(road.length-1),nearest=Math.floor(along);
    const [vx,vy]=road[nearest].map((value,index)=>value+(road[Math.min(road.length-1,nearest+1)][index]-value)*(along-nearest));
    ctx.fillStyle='#fff2a0';ctx.fillRect(point(vx,w)-3,point(vy,h)-2,6,4);
    ctx.strokeStyle='#f9df87a6';ctx.strokeRect(point(vx,w)-5,point(vy,h)-4,10,8);
    if(['rain','thunder','cyclone'].includes(state.weather)) {
      const cloud=ctx.createRadialGradient(w*(.35+.24*wave(t*.11)),h*.45,3,w*(.35+.24*wave(t*.11)),h*.45,w*.6);
      cloud.addColorStop(0,'#8cb4ca45');cloud.addColorStop(1,'#92b8d200');ctx.fillStyle=cloud;ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#b1d4dd36';
      for(let i=0;i<35;i++){const x=(i*37.13+t*7)%w,y=(i*23.31+t*46)%h;path(ctx,[[x,y],[x+2,y+8]]);ctx.stroke();}
    }
  };
}

const art = new Map();
function imageFor(key) {
  if(!art.has(key)){const image=new Image();image.src=parkMedia('specimens',key,'webp');art.set(key,image);}
  return art.get(key);
}

export function cameraPainter(canvas) {
  return (state,t,key,index) => {
    const size=canvasSize(canvas);if(!size)return;
    const {ctx,w,h}=size;
    const battery=[8,9,12,19,26].includes(index);
    const darkness=!state.main || ['night','thunder','cyclone'].includes(state.weather) || state.incident && !['normal','restored'].includes(state.incident.phase);
    const online=state.available.cameras || battery;
    const scene=ctx.createLinearGradient(0,0,0,h);scene.addColorStop(0,darkness?'#091713':'#25534e');scene.addColorStop(1,'#070c12');ctx.fillStyle=scene;ctx.fillRect(0,0,w,h);
    if(!online) {
      ctx.fillStyle='#eab691';ctx.font='13px monospace';ctx.textAlign='center';ctx.fillText('NO SIGNAL / CIRCUIT OFFLINE',w*.5,h*.52);ctx.textAlign='start';
    } else {
      for(let i=0;i<21;i++){
        const x=(i*31.8+index*8)%w,y=h*(.24+.2*wave(i*3));
        ctx.fillStyle=darkness?(i%2?'#152820':'#20382b'):(i%2?'#284f43':'#386456');
        path(ctx,[[x-12,h*.79],[x,y],[x+22,h*.79]],true);ctx.fill();
        ctx.strokeStyle='#13302b77';path(ctx,[[x+4,y+16],[x+4,h*.80]]);ctx.stroke();
      }
      const life=state.animals[key];
      if(life) {
        const body=imageFor(key),move=angle(life.angle+t*.064),x=w*(.53+.24*Math.sin(move)),y=h*(.43+.08*Math.cos(move));
        if(body.naturalWidth){const width=w*(key==='rex'?.43:.28);const height=width*body.naturalHeight/body.naturalWidth;
          ctx.filter=darkness?'brightness(.20)':'brightness(.45) sepia(.8) hue-rotate(87deg)';ctx.drawImage(body,x-width/2,y-height/2,width,height);ctx.filter='none';}
        if(darkness && (life.behavior==='Hunting' || life.behavior==='Attacking' || wave(t*.52+index)>.66)) {
          ctx.shadowColor='#fbd27b';ctx.shadowBlur=7;ctx.fillStyle='#efc075';
          ctx.fillRect(x+w*.085,y-9,4,4);ctx.fillRect(x+w*.085+8,y-9,4,4);ctx.shadowBlur=0;
        }
      }
      ctx.strokeStyle='#789e89a9';ctx.lineWidth=2;
      for(let i=0;i<11;i++){const x=i*w/10;path(ctx,[[x,h*.63],[x-3,h*.94]]);ctx.stroke();}
      for(const y of [.67,.76,.85,.92]){path(ctx,[[0,h*y],[w,h*y-.04*h]]);ctx.stroke();}
      if(['rain','thunder','cyclone'].includes(state.weather)){
        ctx.lineWidth=1;ctx.strokeStyle='#a8e1e235';
        for(let i=0;i<54;i++){const x=(i*523.27+t*16)%w,y=(i*61.7+t*110)%h;path(ctx,[[x,y],[x+3,y+13]]);ctx.stroke();}
      }
    }
    if (state.incident?.phase==='corrupt' || !online) {
      ctx.fillStyle='#b5d1bc33';for(let i=0;i<11;i++)ctx.fillRect(0,(i*31+t*48)%h,w,1+i%3);
    }
    ctx.fillStyle='#131b1a68';for(let y=2;y<h;y+=4)ctx.fillRect(0,y,w,1);
    ctx.fillStyle='#d8eee3';ctx.font='11px monospace';ctx.fillText(online?(darkness?'NIGHT VISION':'LIVE CAMERA'):'FAULT / NO FEED',10,17);
    ctx.textAlign='right';ctx.fillStyle='#f78d76';ctx.fillText('● REC',w-10,17);ctx.textAlign='left';
  };
}

export function treeScene(getState, getData) {
  const pin=(p,a,y)=>pulse(Math.hypot(Math.min(Math.abs(angle(p.theta-a-.18)),Math.abs(angle(p.theta-a+.18)))*.33,p.height-y),.16);
  return (point,t) => {
    const state=getState(); if(!state)return [0,0,0];
    const {x,z,height,id}=point, theta=Math.atan2(x,z), phase=state.incident?.phase, scene=state.scene;
    const age=state.now-(state.incident?.phaseAt ?? scene?.start ?? state.now);
    const data=getData();
    const current=scene?.key || (state.tour && data.tour[state.tour.stop]?.[0]);
    const animal=data.species.find(row=>row[0]===current);
    const w=wave(theta*3+height*9-t*.62), patch=wave(height*6+id*.45+t*1.3);
    let base=mix([11,28,12],GREEN,.34+w*.26);
    base=mix(base,GOLD,w**5*(.24+height*.34));
    const ambient=state.ambient || (scene?.kind==='ambient'?scene.key:null);
    if(ambient==='amber')base=color('f4a53e',(.30+.50*w)*(1-.65*pulse(Math.hypot(x,height-.49),.24)));
    if(ambient==='sunset' || phase==='restored')base=mix(color('633785',height),GOLD,1-height);
    if(ambient==='ocean')base=color('32b5e7',.16+.42*wave(height*15+x*8-t)*wave(z*10-height*12+t*.7));
    if(ambient==='territory')base=mix([6,18,9],GREEN,.72*pin({...point,theta},t*.49,.58));
    if(ambient==='emergency')base=color('e73325',.10+.55*wave(theta-t)**7);
    if(ambient==='christmas')base=color(['a72728','92b947','efbd50'][Math.floor((height*8+theta+t*.32+8)%3)],.64+.27*w);
    if(animal && !state.incident && !ambient){
      const patterns={brachiosaurus:w*pulse(height-wave(t*.65),.47),triceratops:pulse(height-(t*.32)%1,.32),gallimimus:wave(theta*7+t*5+id*.6)**9,
        parasaurolophus:pulse((height+t*.32)%1-.52,.24),dilophosaurus:wave(theta*5+t)**4*pulse(height-.64,.35),stegosaurus:wave(height*31-t)**7*pulse(x,.34),
        ankylosaurus:pulse(height-.19,.21)*w, rex:pin({...point,theta},.22,.64),raptor:pulse(angle(theta-t*.9),.57),spinosaurus:pulse(angle(theta-t*.74),.58)*pulse(height-.56,.47),
        carnotaurus:pulse(height-(t*.91)%1,.28),compy:patch**9*wave(t*2+theta*10)**5,pteranodon:pulse(height-.74-.10*w,.26),mosasaurus:pulse(height-wave(t*1.1),.26)};
      base=mix(color(animal[15],.22),color(animal[15]),.86*(patterns[current]??w));
      if(current==='rex' && scene?.kind==='encounter') base=mix(base,WHITE,.48*pulse(age-9.2,1.6));
    }
    if(scene?.kind==='secret') {
      if(['dna','life'].includes(current))base=mix(color('080e17'),current==='dna'?BLUE:GOLD,wave(theta*2-height*18+t)**12);
      else if(current==='festive')base=color(['c92935','40ad51','ecbd53'][Math.floor((height*8+w*2+t*.45)%3)],.7);
      else if(current==='fossil' || current==='expense')base=mix([37,22,3],GOLD,.72*w);
      else if(current==='denied')base=color('d33236',.16+.43*patch**8);
      else base=mix([8,13,8],GOLD,.8*pin({...point,theta},theta*.34,.55)+.45*pulse(height-(t*.43)%1,.26));
    }
    if(ambient==='storm' || phase==='storm' || (!phase && ['rain','thunder','cyclone'].includes(state.weather)))
      base=mix([10,26,41],BLUE,.77*pulse((height+t*1.33+id*.23)%1-.45,.17));
    if(phase==='surge' && Math.floor((theta+Math.PI)*3+age)%3===0)base=base.map(value=>value*.13);
    const dark=phase==='blackout' || !phase && !ambient && !state.main && state.generator!=='online';
    if(dark)base=[0,0,0];
    if(['backup','approach','damage','evacuate','recover'].includes(phase))base=color('ee291a',.04+.58*wave(theta-t*.93)**6);
    if(phase==='eyes')base=mix([1,2,2],GOLD,.92*pin({...point,theta},state.animals.rex?.angle||0,.64));
    if(phase==='attack')base=mix(color('8c3719',.26),WHITE,pulse(Math.hypot(x,z,height-.64)-age*.78,.41)*(state.settings.reduced?.43:.86));
    if(phase==='frill')base=mix(color('7d9b26',.36),GOLD,pulse(height-.62,.41)*wave(theta*5+t)**3);
    if(phase==='headlights')base=mix([12,25,49],GOLD,.83*pin({...point,theta},-.40,.29));
    if(phase==='corrupt' || phase==='failed')base=color('d33c32',.09+.50*patch**8);
    if(['hunt','quiet'].includes(phase) || phase==='recover' && ['raptors','kitchen'].includes(state.incident.key)) {
      base=color(state.incident.key==='kitchen'?'becbd8':'2f5738',.11+.1*patch);
      for(const [name,creature] of Object.entries(state.animals))if(/^raptor\d$/.test(name) || name==='raptor' && state.incident.key==='kitchen')
        base=mix(base,GOLD,pin({...point,theta},creature.angle,creature.height)*(creature.reveal>state.now?.93:.15));
    }
    if(!ambient && !phase && !state.available[circuits[Math.floor((theta+Math.PI)/TAU*6)%6]])base=base.map(value=>value*.14);
    if(state.beam.on && !ambient) {
      const target=state.beam.angle, diff=Math.abs(target)>1.2?angle(theta-target):angle(Math.atan2(x*1.3,z+1.3)-target*.66);
      base=mix(base,WHITE,.87*pulse(diff,.08+state.beam.width*.59)*(1-Math.abs(height-.5)*.58));
    }
    for (const event of dark ? [] : state.events.slice(-6)) {
      const lightAge=state.now-event.start;
      if(lightAge<0 || lightAge>1.64 || !event.light)continue;
      const ride=pulse(height-lightAge*.70,.22);
      if(event.light==='footstep')base=mix(base,GOLD,ride*(.25+Math.min(.66,.11*(Number(event.detail)||2))));
      else if(['fence','reroute','restore','generator'].includes(event.light))base=mix(base,BLUE,ride*.88);
      else if(['scan','flood','locate','diagnostic'].includes(event.light))base=mix(base,WHITE,.70*pulse(angle(theta-(lightAge*2-1)),.50));
      else if(event.light==='lightning')base=mix(base,WHITE,(state.settings.reduced?.25:.52)*pulse(lightAge-.18,.40)*pulse(angle(theta+.5),.9));
    }
    return base.map(channel=>Math.round(clamp(channel,0,255)*.28));
  };
}
