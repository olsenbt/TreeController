import { performances, programme, afterglow, sceneAt, stagePoint, rgbAt } from './performances.js';

const $ = id => document.getElementById(id);
const tracks = [...performances,programme];
const clock = t => Math.floor(t/60) + ':' + String(Math.floor(t%60)).padStart(2,'0');

export function performanceEffect(script, start = 0) {
  const selection = tracks.find(s => s.script === script);
  if (!selection) return;
  let time, scene;
  const points = new WeakMap();
  return {
    script, name: selection.name, detail: selection.detail, selection, start,
    requiresUpdatedPi:true, path:'/run_script?' + new URLSearchParams({script,start}),
    preview(point, elapsed) {
      if (time !== elapsed) {
        time = elapsed;
        scene = sceneAt(selection,start+elapsed);
      }
      if (!points.has(point)) points.set(point,stagePoint(point));
      return rgbAt(scene,points.get(point));
    },
  };
}

// Small illuminated line drawings for the four programme covers.
function cover(canvas, script) {
  const ctx = canvas.getContext('2d');
  canvas.width = canvas.height = 320;
  ctx.translate(160,160);
  ctx.scale(2,2);
  ctx.globalCompositeOperation = 'lighter';
  function path(fn,color,width = .8) {
    ctx.beginPath();
    for (let i=0; i<=220; i++) ctx.lineTo(...fn(i/220));
    ctx.strokeStyle = ctx.shadowColor = color;
    ctx.lineWidth = width;
    ctx.shadowBlur = 7;
    ctx.stroke();
  }
  const {sin,cos,PI} = Math;
  const tau = PI*2;
  if (script==='starfall') {
    ctx.rotate(-.53);
    for (let i=0; i<6; i++) {
      path(t=>[(39+i*8)*cos(t*tau), (8+i*2)*sin(t*tau)],i%2?'#509aff99':'#ac4cffaf');
    }
    ctx.rotate(.53);
    for (let i=0;i<8;i++) {
      ctx.rotate(PI/4);
      path(t=>[0,t*(i%2?45:26)],'#ffba6b',1.3);
      path(t=>[9*(1-t)**4,37*t],'#ffe2ae');
      path(t=>[-9*(1-t)**4,37*t],'#fffecf');
    }
  } else if (script==='undertow') {
    for (let i=0;i<21;i++) {
      path(t=>[t*165-90,22*sin(6*t+i*.11)+10*sin(10*t+i*.14)+i*2-16],i%4?'#00b4cdad':'#69ffcf');
    }
  } else if (script==='glass_cathedral') {
    for (let i=0;i<12;i++) {
      ctx.rotate(PI/6);
      path(t=>[12*sin(t*tau),29-25*cos(t*tau)],'#fc4c96cb');
      path(t=>[7*sin(t*tau),26-18*cos(t*tau)],'#6f88ff');
    }
    for (const r of [14,55,59]) path(t=>[r*sin(t*tau),r*cos(t*tau)],'#ffb345');
  } else {
    for (const side of [-1,1]) for (let i=0;i<12;i++) {
      path(t=>[side*((62-i*3)*t+7*sin(6*t)),37-84*t+12*sin(5*t)+i*(t*6-3)],i%3?'#ff3b17c9':'#ffae28');
    }
  }
}

export function showPlayer(play) {
  const cards = $('shows-grid');
  let current, timer, origin;
  function launch(script,start=0) {
    play(performanceEffect(script,start));
  }
  $('shows-all').textContent = '▶  Play all · ' + clock(programme.duration);
  $('shows-all').dataset.show = programme.script;
  $('shows-all').onclick = () => launch(programme.script);
  for (const show of performances) {
    const card = document.createElement('button');
    card.type = 'button';
    card.dataset.show = show.script;
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden','true');
    cover(canvas,show.script);
    const time = document.createElement('span');
    time.textContent = '▶  ' + clock(show.duration);
    const title = document.createElement('strong');
    title.textContent = show.name;
    card.append(canvas,time,title);
    card.onclick = () => launch(show.script);
    cards.append(card);
  }
  const jump = $('show-jump');
  jump.onchange = () => {
    const start = Number(jump.value);
    jump.selectedIndex = 0;
    launch(current.script,start);
  };
  $('show-replay').onclick = () => launch(current.script);

  function tick() {
    if (!current || document.hidden) return;
    const selection = current.selection;
    const elapsed = Math.max(0,(performance.now()-origin)/1000);
    const {show,title,t} = sceneAt(selection,elapsed);
    const tour = selection===programme;
    const pos = tour ? elapsed%programme.duration : Math.min(t,show.duration);
    $('show-act').textContent = (tour ? show.name+' · ' : '') + title;
    $('show-time').textContent = clock(pos)+' / '+clock(selection.duration);
    $('show-progress').style.transform = 'scaleX(' + pos/selection.duration + ')';
    timer = setTimeout(tick,200);
  }
  document.addEventListener('visibilitychange',()=>{ clearTimeout(timer); tick(); });

  return {
    sync(effect,olympia,disabled) {
      $('shows').hidden = !olympia;
      $('show-player').hidden = !effect.selection;
      $('hero').classList.toggle('on-stage',!!effect.selection);
      for (const card of document.querySelectorAll('[data-show]')) {
        card.setAttribute('aria-pressed',String(card.dataset.show===effect.script));
        card.disabled = disabled;
      }
      jump.disabled = $('show-replay').disabled = disabled;
      if (current===effect) return;
      clearTimeout(timer);
      current = effect.selection ? effect : null;
      if (!current) return;
      origin = performance.now()-effect.start*1000;
      const label = new Option('Jump to act…','');
      label.disabled = true;
      jump.replaceChildren(label);
      let offset = 0;
      for (const show of effect.selection===programme ? performances : [effect.selection]) {
        const group = document.createElement('optgroup');
        group.label = show.name;
        for (const [start,title] of [...show.acts,[show.duration,'Afterglow']]) {
          group.append(new Option(clock(start+offset)+' · '+title,String(start+offset)));
        }
        jump.append(group);
        offset += show.duration+afterglow;
      }
      jump.selectedIndex = 0;
      tick();
    },
    follow(window) {
      if (current && window.source && window.tick < 1e10) origin = window.start - window.tick*1000/window.fps;
    },
  };
}
