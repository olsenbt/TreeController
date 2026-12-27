// The preview and offline renderer share the same score. Distances are in
// tree heights. Chords cross the wrap of the cone without a visible seam.
const { sin, cos, abs, sqrt, atan2, floor, min, max, PI } = Math;
const tau = 2 * PI;
const frac = x => x - floor(x);
const clamp = x => min(1, max(0, x));
const wave = x => .5 + .5 * cos(x);
const band = (x, radius) => max(0, 1 - abs(x) / radius);
const hash = i => frac(sin(i * 78.233 + 42.1) * 43758.5453);
function ease(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}
const violet = [93,0,255], blue = [0,38,255], ice = [0,202,255], turquoise = [0,255,162];
const gold = [255,132,0], pearl = [255,222,140], pink = [255,0,83], red = [255,12,0];
const gems = [pink,gold,turquoise,ice,blue,violet,[225,0,255]];
const jewel = x => gems[floor(frac(x) * gems.length)];
const scale = (c, k) => [c[0]*k, c[1]*k, c[2]*k];
const add = (a, b, k) => [a[0]+b[0]*k, a[1]+b[1]*k, a[2]+b[2]*k];
const mix = (a, b, k) => add(scale(a, 1-k), b, k);
const length = (x, y, z = 0) => sqrt(x*x + y*y + z*z);
const dust = (p, t) => wave(t * (1.3 + p.seed * 3) + 67*p.seed) ** 36;
const chord = (p, angle) => 2 * p.r * sin((p.a - angle) / 2);

export function stagePoint({id, x, z, height: h}) {
  // The scan leans slightly towards -x at the tip. Follow its centre line.
  x += .036 * (h - .4);
  const r = max(.075, length(x, z));
  return {x, z, h, r, a: atan2(z,x), seed: hash(id)};
}

// Spherical shock fronts at different depths. The cross sections accelerate
// across nearby branches and arrive on the far side later.
function nova(p, t, period, radius, color) {
  const n = floor(t / period);
  const age = frac(t / period);
  const dx = p.x - .14*cos(n*2.4), dz = p.z - .14*sin(n*2.4);
  const dy = p.h - (.22 + .48*hash(n));
  const d = length(dx,dy,dz) - radius * (1 - (1-age)**2);
  const edge = band(d,.084);
  const ash = band(d+.11,.16) * dust(p,t);
  return add(scale(color, edge + ash + .23*band(d,.23)), pearl, edge ** 5 * .83);
}

function observatory(p,t) {
  const {h,a} = p;
  const star = dust(p,t);
  const dawn = ease(t/11);
  const rise = .08 + .83*dawn;
  const arc = a - t*1.4 + h*6;
  const veil = wave(a*2 + h*11 - t*.6) ** 3;
  const light = band(h-rise, .15) * (.32 + wave(arc)**5);
  const wake = ease((rise-h)*10);
  return add(add(scale(violet,.045+veil*wake*.48),ice, light + .18*star),
    pearl, (.12 + .88*wake)*star**2 + light**3 + band(h-1,.12)*dawn*wave(t*4));
}

function orrery({x,z,h,a,seed},t) {
  let rgb = scale(blue,.06);
  for (let i=0; i<3; i++) {
    const phi = .52*t + i*tau/3;
    // Slice with three rotating, tilted planes, each with a pair of moons.
    const y = h-.49 + (x*cos(phi)+z*sin(phi)) * (1.1+.62*sin(.41*t));
    const ring = band(y,.073);
    const moon = wave(2*a + 3*phi - (i===1 ? -4 : 4)*t) ** 5;
    rgb = add(rgb,[ice,pink,gold][i],ring*(.58+moon));
    rgb = add(rgb,pearl,ring*moon**2);
  }
  return add(rgb,violet,wave(seed*60+t*3)**48*.53);
}

function eclipse({x,z,h,seed},t) {
  const turn = t*.4;
  const r = length(x*cos(turn) + z*sin(turn), h-.43);
  const angle = atan2(h-.43,x*cos(turn) + z*sin(turn));
  const radius = .12 + .22*ease(t/9) - .32*ease((t-10)/7);
  const d = r - radius;
  const fire = wave(13*angle + 4*sin(5*angle+t*2) + t*2);
  const flare = band(d-.055*fire, .115) * ease((d+.03)*38);
  const sky = scale(violet,ease(d*9)*(.16+.68*wave(41*seed+t*3)**24));
  return add(add(add(sky,red,flare*1.5),gold,band(d,.049)),pearl,band(d,.023)*.9);
}

function supernova(p,t) {
  const strike = .73*band(t,.65);
  const front = nova(p,t,3.5,.69,jewel(floor(t/3.5)*.41));
  const rear = nova(p,t+1.7,3.5,.56,ice);
  const quasar = wave(3*p.a + 9*p.h - t*(2+.104*t))**8;
  const wake = add(scale(violet,.08+.42*quasar),gold,dust(p,t)*(.46+quasar));
  return add(add(add(front,rear,.85),wake,1),pearl,strike);
}

function spiralGalaxy({x,z,a,h,seed},t) {
  const tilt = .65*sin(.34*t);
  const u = x*cos(tilt)+z*sin(tilt);
  const v = h-.43 + .42*(z*cos(tilt)-x*sin(tilt));
  const d = length(u,v);
  const arm = 2*atan2(v,u) + 19*d - 1.65*t;
  const stars = wave(69*seed + t*3)**16;
  return add(add(scale(violet,.09 + .53*wave(arm+1)),ice,wave(arm)**7),
    pearl, band(d,.11) + stars * (.14+.85*wave(arm+.75)));
}

function meteors(p,t) {
  let c = scale(blue,.055);
  for (let i=0; i<8; i++) {
    const age = frac(t/(2.2 + hash(i)) + i*.38197);
    const d = p.h - (1.15 - 1.66*age*age);
    const rail = chord(p,i*2.4 + p.h*(i%2 ? 2 : -2) + t*.25);
    const streak = band(rail, .089) * band(d, d<0 ? .068 : .39);
    c = add(c,i%2 ? gold : ice,1.5*streak);
    c = add(c,pearl,streak**2);
  }
  const sparks = band(p.h,.16)*wave(t*5+p.a*3)**5;
  return add(add(c,turquoise,sparks),violet,.11+.59*dust(p,t));
}

// Ballistic shells launch from the skirt. After ignition the sparks expand,
// then slow, droop and split into coloured spokes and trailing points.
function pyrotechnics(p,t,hot = false) {
  let c = scale(hot ? red : violet,.065);
  const interval = hot ? .52 : .63;
  const n = floor(t/interval);
  for (let i=n; i>=max(0,n-5); i--) {
    const age = t-i*interval;
    const h = .41 + .47*hash(i+9);
    const dx = chord(p, i*2.4+.8);
    const s = age-.86;
    if (s<0) {
      const y = p.h - h*(1-(s/.86)**2);
      c = add(c,pearl,1.6*band(dx,.067)*band(y,y>0?.048:.29));
      continue;
    }
    const dy = p.h-h+.155*s*s;
    const d = length(dx,dy);
    const ring = d - (.32+.15*hash(i))*(1-Math.exp(-2.8*s));
    const rays = wave((i%3+7)*atan2(dy,dx)+i) ** 2;
    const spark = band(ring,ring>0?.067:.145)*(.24+rays);
    const fade = clamp(1.45-s*.68);
    c = add(c,hot ? [red,gold,pink][i%3] : jewel(i*.39), 1.52*spark*fade);
    c = add(c,pearl,fade*(band(d,.19)*band(s,.4)+spark**3+band(ring+.12,.15)*dust(p,t)));
  }
  return c;
}

// Undertow • surfaces refract, the waterline falls and the current reverses.
function caustics({x,z,h,a},t) {
  const u = 14*x + 3*sin(6*h+.86*t) + 6*z;
  const v = 15*h + 2*sin(10*z+t) + t;
  const cell = sin(u+t) + cos(v) + sin(11*z-v*.6-t) + .4*cos(4*a+t);
  const sun = wave(a*3 + h*3 + sin(t*.55)) ** 5;
  return add(add(scale(blue,.14+.42*sun),ice,band(cell,.64)*(.2+.84*sun)),
    turquoise,band(cell,.24)**2+.18*sun);
}

function plunge(p,t) {
  const water = .99 - .97*ease(t/13) + .071*sin(3*p.a+2*t);
  const shore = p.h-water;
  const foam = band(shore,.12);
  const stars = add(scale(violet,.04),ice,dust(p,t)*.63);
  return add(mix(caustics(p,t),stars,ease((shore+.03)*12)),turquoise,foam);
}

function sonar(p,t) {
  const sweep = wave(p.a-1.64*t-8*p.h)**14;
  const depth = length(p.x-.18*sin(t), p.h-.19, p.z-.18*cos(t));
  const ping = band(frac(depth*2.6-t*.95)-.5,.14);
  return add(add(scale(blue,.07+sweep*.45),turquoise,ping*(.4+.7*sweep)),
    ice,dust(p,t)*(.26+ping));
}

function medusae(p,t) {
  let c = scale(blue,.094+.19*wave(2*p.a+t*.3));
  for (let i=0; i<5; i++) {
    const pulse = wave(2.9*t+i*2);
    const y = p.h - (1.6*frac(t/10 + i*.39) - .22 - .038*pulse);
    const dx = chord(p,i*2.4 + t*.27 + .38*sin(.82*t+i) + .21*sin(29*y+t*3)*clamp(-y*9));
    const r = .132 - .031*pulse;
    const bell = length(dx/r,y/.118);
    const dome = y>-.018 ? .56*band(bell,1.35)+.95*band(bell-.82,.39) : 0;
    const silk = y<0 ? band(y,.39)*band(dx,r*1.15)*(.23+wave(105*dx)**3) : 0;
    c = add(c,[violet,turquoise,pink][i%3],1.35*(dome+silk));
    c = add(c,ice,dome**3 + silk*.5);
  }
  return c;
}

function shoal(p,t) {
  const flow = .5 + .24*sin(p.a+t*.86) + .082*sin(p.a*3-t*.79);
  const y = p.h-flow;
  let c = add(scale(blue,.096),ice,band(y,.27)*.36);
  // Stagger the school in three lanes, banking together around each bend.
  for (let i=0; i<3; i++) {
    const d = y+(i-1)*.12+.027*sin(5*p.a+8*t+i);
    const phase = frac((p.a+t*(1.31+.17*i))/tau*5+i*.42);
    const tail = band(phase-.7,.2)*band(abs(d)-.04,.04);
    const body = band(d,.072)*band(phase-.4,.25);
    c = add(c,i===1 ? gold : turquoise,body*1.7+tail);
  }
  return c;
}

function vortex(p,t) {
  const eye = p.h-.45 + .13*cos(.67*t);
  const current = p.a*3 + eye*eye*23 + t*(2+.07*t);
  const curl = wave(current)**6;
  const plume = wave(2*p.a-eye*21-2.4*t)**9;
  return add(add(scale(violet,.11+.53*plume),ice,curl),turquoise,
    wave(current+1)**4*.84+band(eye,.12)*dust(p,t));
}

function breakers(p,t) {
  const u = 2*p.a+t*1.84;
  const d = p.h - .5 - .32*sin(u) - .13*cos(u*2+t*.7);
  const froth = band(d,.12);
  const sea = mix(caustics(p,t),scale(violet,.113),ease(d*16));
  return add(add(sea,turquoise,froth*.89),pearl,band(d,.055)*(.54+dust(p,t)));
}

// Glass Cathedral • facets, vertical pipes, pointed lancets and a rose window.
function lancets(p,t) {
  const col = (p.a+.13*t)/tau*8;
  const u = abs(frac(col)-.5)*2;
  const arch = p.h - .88 + .31*u*u;
  const on = ease((t-4*wave(3*p.a)-p.h*6+1)*.75);
  const halo = wave(3*p.a-t*1.5+6*p.h);
  const pane = band(u,.99)*ease(-arch*20);
  return add(add(scale(violet,.07),jewel(floor(col)*.42),pane*(.42+halo)*on),
    gold,(band(arch,.062)+band(u-1,.27)*ease(-arch*20))*(.24+.76*on));
}

function pipes(p,t) {
  const col = floor((p.a/ tau+.5)*12);
  const beat = t*2;
  const note = n => .15+.75*wave(col*.99-n*1.3)*(.73+.27*sin(n*.72));
  const edge = note(floor(beat)) + (note(floor(beat)+1)-note(floor(beat)))*ease(frac(beat));
  const d = p.h-edge;
  const flute = wave(12*p.a+PI);
  const light = .18+.82*flute;
  return add(scale(jewel(col/12+t/12),light*(.07+ease(-d*15))),
    pearl, band(d,.073)*.87);
}

function rose(p,t) {
  const u = p.x*cos(t*.26)+p.z*sin(t*.26);
  const y = p.h-.41;
  const r = length(u,y);
  const theta = atan2(y,u);
  const petal = wave(8*theta+t*1.45);
  const d = r - (.104+.139*petal);
  const pane = wave(8*theta+t*1.45+PI) * band(r-.18,.23);
  const spokes = wave(8*theta-t*.95)**8;
  let c = add(scale(blue,.11),pink,band(d,.129)*.81);
  c = add(c,violet,pane*.9 + spokes*ease((r-.21)*14));
  c = add(c,ice,band(r-.294,.046)+spokes*band(r-.36,.26)*.52);
  return add(c,gold,band(d,.036) + band(r,.084));
}

function mosaic(p,t) {
  const u = p.a*3/tau + .29*sin(.92*t);
  const v = p.h*3.85+t*.46;
  const x = u+v, y = u-v;
  const panes = jewel(floor(x)/3 + 2/3*floor(y) + .068*floor(v));
  const edge = min(abs(frac(x)-.5),abs(frac(y)-.5));
  return add(scale(panes,1.6*(.5-edge)+.063),gold,band(edge-.5,.125)*wave(2*p.a-t*2)**3);
}

function shafts(p,t) {
  let c = scale(blue,.08);
  for (let i=0; i<4; i++) {
    const a = i*PI/4 + .58*sin(t*.92+i*1.8);
    const dist = p.x*cos(a) + p.z*sin(a) + (.5-p.h)*.33*sin(.85*t+i*2);
    const beam = band(dist,.057);
    c = add(c,[gold,ice,pink,violet][i],beam**2*(.73+.45*wave(p.h*8+i+t*3)));
  }
  return c;
}

function kaleidoscope(p,t) {
  const facet = abs(sin(p.a*3 + .79*t));
  const fold = p.h*12 + 3*facet*cos(.63*t) + t*2;
  const pane = wave(fold);
  const gem = mix(pink,blue,facet);
  return add(add(scale(gem,.16+pane*.78), turquoise, wave(fold+2.4)**6),
    gold,wave(2*fold+1.2)**14);
}

// Firebird • a bed of coals opens into wings, collapses to ash and reignites.
function coals(p,t) {
  const u = 17*p.x + 4*sin(6*p.h-.72*t);
  const v = 14*p.z + 3*cos(8*p.h+.83*t);
  const fault = sin(u)+cos(v)+sin(17*p.h-t);
  const heat = ease((.19+t*.056-p.h)*6);
  return add(add(scale(red,(.07+.53*wave(fault*2))*heat),gold,band(fault,.39)*heat),
    pink,dust(p,t)*.45);
}

function forge(p,t) {
  const flame = p.h-.39-.16*sin(p.a*4+t*1.8) - .18*sin(19*p.x+t*.94+4*p.h);
  const lick = wave(p.a*5+p.h*6+3*sin(8*p.h-2.1*t));
  const tongue = ease((.16-flame+.28*lick)*4);
  return add(add(scale(red,.043+tongue*.91),gold,tongue*lick**2),
    pearl,dust(p,t)*band(flame-.22,.32)+.51*band(flame+.23,.1));
}

function wings(p,t,iceAge=false) {
  // Project paired wings on a turning plane so every side sees a full span.
  const phi = .36*t;
  const side = abs(p.x*cos(phi)+p.z*sin(phi));
  const flap = sin(2.6*t+.48*sin(2.6*t));
  const chest = .48+.082*sin(2.6*t-.6);
  const y = p.h-chest;
  const back = y - side*(1.21+flap) + 2.74*side*side;
  const quills = wave(35*side-10*y-2*t)**2;
  const body = band(side,.046)*band(y,.46);
  const crest = band(back,.096);
  const plume = band(back+.115,.237)*(.24+.76*quills);
  const tail = band(side-.10*sin(5*y)**2,.082)*band(y+.32,.29);
  const c = add(scale(iceAge ? blue : red,.055+plume+tail),iceAge ? ice : gold,
    crest+.75*body+.65*plume);
  return add(c,pearl,body**2 + crest**4 + dust(p,t)*.16);
}

function ashes(p,t) {
  const fall = 1-frac(t*(.11+.14*p.seed)+p.seed);
  const cinder = band(p.h-fall,.109);
  const ground = ease((.14-p.h)*9);
  const cool = ease((t-4-p.h*6)/6);
  return add(scale(mix(red,blue,cool), .061 + cinder + .28*ground),
    mix(gold,ice,cool), cinder**3+.87*ground*dust(p,t));
}

function duel(p,t) {
  const u = p.a + 7*p.h*cos(.53*t) - 1.86*t;
  const border = cos(u)+.14*sin(20*p.h-4*t);
  const weather = wave(p.a*4 + p.h*18 - 6*t)**4;
  const c = mix(blue,red,ease(.5+4*border));
  return add(add(scale(c,.23+.75*weather),border>0?gold:ice,band(border,.47)),
    pearl,band(border,.13)*.79);
}

function fountains(p,t) {
  let c = scale(red,.074);
  for (let i=0; i<7; i++) {
    const u = frac(t/2.5 + .39*i);
    const d = p.h - 4*u*(1-u)*(.64+.35*hash(i));
    const jet = band(chord(p,i*tau/7 + (u-.5)*(i%2 ? 2 : -2) + .42*t), .126);
    const plume = jet*band(d,d*(.5-u)>0?.085:.29);
    c = add(c,i%2?pink:gold,1.32*plume);
    c = add(c,pearl,plume**2+.35*jet*dust(p,t));
  }
  return c;
}

function coronation(p,t) {
  const crown = .59+.25*wave(6*p.a+2*t);
  const flame = band(p.h-crown,.094);
  const ring = band(frac(p.h*2-t*.78)-.5,.21);
  return add(add(scale(red,.17+.7*wave(3*p.a+13*p.h-4*t)),gold,flame+ring),pearl,
    flame**3+ring*dust(p,t));
}

export const afterglow = 16;
function coda(p,time,show) {
  const u = tau*time/afterglow;
  const glint = wave(7*u+63*p.seed)**23;
  const curl = wave(2*p.a+10*p.h-2*u+sin(3*u+4*p.h));
  const breath = wave(3*u-12*p.h+p.a);
  const light = add(add(scale(show.base,.09+.48*curl**3),show.accent,
    .65*breath**7+.15*glint),pearl,glint**2*.82);
  // The four encores share a field of starlight at the seam, so the same
  // stored frames lead into either another performance or a quiet reprise.
  return mix(starlight(p,time),light,ease((1-cos(u))*2));
}

function starlight(p,time) {
  const glint = wave(tau*7*time/afterglow+63*p.seed)**14;
  return add(scale(blue,.051+.12*wave(2*p.a+7*p.h)),pearl,glint*.85);
}

// Times mark the arrival of each scene. Crossfades start before these cues.
export const performances = [
  {
    script:'starfall', name:'Starfall', duration:144, base:violet, accent:ice,
    detail:'From the first glimmer of a star to a sky full of fireworks.',
    acts:[
      [0,'First light',observatory], [16,'Clockwork heavens',orrery], [36,'Eclipse',eclipse],
      [54,'Supernova',supernova,.32], [72,'Spiral galaxy',spiralGalaxy],
      [94,'Meteor shower',meteors], [116,'A thousand suns',pyrotechnics],
      [136,'Crown of stars',(p,t)=>add(pyrotechnics(p,t+20),nova(p,t,2,1,gold),.85)],
    ],
  },
  {
    script:'undertow', name:'Undertow', duration:112, base:blue, accent:turquoise,
    detail:'Dive below the waves and follow the lights back to the surface.',
    acts:[
      [0,'Sunlit shallows',caustics], [16,'Below the tide',plunge], [32,'Echo sounding',sonar],
      [46,'Jellyfish ballet',medusae], [66,'Silver shoal',shoal], [82,'Whirlpool',vortex],
      [98,'Breakers',breakers],
    ],
  },
  {
    script:'glass_cathedral', name:'Glass Cathedral', duration:120, base:violet, accent:gold,
    detail:'A vaulted hall of stained glass, with a rose window that turns in the light.',
    acts:[
      [0,'Gilded arches',lancets], [16,'Organ pipes',pipes], [34,'Rose window',rose],
      [54,'Mosaic',mosaic], [72,'Sun shafts',shafts], [92,'Kaleidoscope',kaleidoscope],
      [110,'The gilded vault',(p,t)=>add(rose(p,t),shafts(p,t),.64)],
    ],
  },
  {
    script:'firebird', name:'Firebird', duration:128, base:red, accent:gold,
    detail:'Embers take flight, fall to ice and rise again in a shower of sparks.',
    acts:[
      [0,'Embers',coals], [16,'The forge',forge], [32,'Wings of flame',wings],
      [50,'Ashfall',ashes], [64,'Wings of ice',(p,t)=>wings(p,t,true)], [78,'Fire and ice',duel],
      [94,'Fountains',fountains], [110,'Rebirth',(p,t)=>pyrotechnics(p,t,true)],
      [121,'Coronation',coronation],
    ],
  },
];
export const programme = {script:'grand_tour', name:'Grand Tour',
  duration:performances.reduce((sum,s)=>sum+s.duration+afterglow,0),
  detail:'All four light shows, back to back.'};

export function sceneAt(selection,seconds) {
  let t = max(0,seconds);
  let show = selection;
  if (selection === programme) {
    t %= programme.duration;
    for (show of performances) {
      if (t < show.duration+afterglow) break;
      t -= show.duration+afterglow;
    }
  }
  const {acts,duration} = show;
  if (t >= duration) return {show,t,title:'Afterglow',render:p=>coda(p,t-duration,show)};
  const i = acts.findLastIndex(([start])=>t>=start);
  const [start,title,draw] = acts[i];
  const [end,,next,fade=1.8] = acts[i+1] || [duration,,p=>coda(p,t-duration,show),3];
  const k = ease(1-(end-t)/fade);
  function render(p) {
    let image = draw(p,t-start);
    if (t < 1.6) image = mix(starlight(p,t),image,ease(t/1.6));
    return k ? mix(image,next(p,t-end),k) : image;
  }
  return {show,t,title,render};
}

export function rgbAt(scene,point) {
  const c = scene.render(point);
  // Retain the strand's 28% ceiling. Scale overbright highlights together
  // so that saturated colours don't clip to white when layers overlap.
  const gain = 71 / max(255,...c);
  return c.map(v => max(0,Math.round(gain*v)));
}
