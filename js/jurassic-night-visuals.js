import { parkMedia } from './jurassic-world.js';
import { cameras } from './jurassic-shifts.js';

export const nightArt = key => parkMedia('night', key, 'webp');
export const creatureArt = key => nightArt(key);
export const thresholdArt = key => nightArt((key === 'rex' ? 'hall-' : 'threshold-') + key);
export const strikeArt = key => nightArt('strike-' + key);
export const dossierArt = key => nightArt('archive-' + key);

const species = ['raptor', 'dilophosaurus', 'rex', 'carnotaurus'];
// Each point is on the floor in front of one transfer gate in the fixed camera plate.
const transferPositions = [
  { species: 'carnotaurus', x: .49, y: .78, width: .29, exposure: 1.04, flip: false },
  { species: 'raptor', x: .19, y: .80, width: .32, exposure: 1.25, flip: true },
  { species: 'dilophosaurus', x: .81, y: .82, width: .32, exposure: 1.26, flip: true },
];
const imageCache = new Map();
// Ground positions and sight lines for each fixed camera, in frame coordinates.
const cameraPlanes = {
  rex: { x: .40, floor: .72, scale: 1.19, slip: .31, temperature: '#ad956d' },
  visitor: { x: .58, floor: .74, scale: .74, slip: .46, temperature: '#9a8a62' },
  carno: { x: .57, floor: .73, scale: .79, slip: .28, temperature: '#7d9f88' },
  tour: { x: .58, floor: .80, scale: .81, slip: .42, temperature: '#987c5b' },
  dilo: { x: .54, floor: .77, scale: .81, slip: .35, temperature: '#789b79' },
  service: { x: .59, floor: .76, scale: .73, slip: .38, temperature: '#a59269' },
  west: { x: .47, floor: .86, scale: 1.03, slip: .24, temperature: '#7a9e82' },
  east: { x: .51, floor: .83, scale: 1.01, slip: .26, temperature: '#a0b79b' },
  power: { x: .60, floor: .78, scale: .77, slip: .30, temperature: '#89a58d' },
};
const animalScales = { rex: .64, carnotaurus: .47, raptor: .45, dilophosaurus: .40 };

function image(url) {
  if (!imageCache.has(url)) {
    const picture = new Image();
    picture.src = url;
    imageCache.set(url, { picture, ready: picture.decode().catch(() => {}) });
  }
  return imageCache.get(url);
}

export function preloadNight() {
  return Promise.all([
    nightArt('office'), nightArt('outpost-west'), nightArt('outpost-east'), ...cameras.map(camera => nightArt(camera.art)),
    nightArt('rex-run-atlas'), nightArt('recovered-transmission'),
    ...species.flatMap(key => [creatureArt(key), strikeArt(key), thresholdArt(key), nightArt('head-' + key)]),
    nightArt('camera-rex-occupied'),
  ].map(url => image(url).ready));
}

function drawTransferAnimals(frame, animals, [left, top, width, height]) {
  for (const position of transferPositions) {
    if (animals[position.species].node !== 'pen') continue;
    const body = image(creatureArt(position.species)).picture;
    if (!body.naturalWidth) continue;
    const x = left + position.x * width;
    const floor = top + position.y * height;
    const w = width * position.width;
    const h = w * body.naturalHeight / body.naturalWidth;
    frame.save();
    frame.filter = 'blur(3px)';
    frame.fillStyle = '#010403b5';
    frame.beginPath();
    frame.ellipse(x, floor - 2, w * .32, Math.max(3, h * .063), 0, 0, Math.PI * 2);
    frame.fill();
    frame.translate(x, floor);
    if (position.flip) frame.scale(-1, 1);
    frame.filter = 'brightness(' + position.exposure + ') saturate(.62) contrast(1.04)';
    frame.drawImage(body, -w / 2, -h, w, h);
    frame.restore();
  }
}

function drawIsolationRex(frame, resident, occupied, bounds) {
  const [left, top, width, height] = bounds;
  frame.save();
  frame.beginPath();
  frame.rect(left + width * .118, top + height * .04, width * .288, height * .53);
  frame.clip();
  const rex = image(nightArt('rex')).picture;
  if (resident.pose >= .6 && rex.naturalWidth) {
    const approach = Math.min(1, (resident.pose - .62) / .3);
    const w = width * (.56 + .14 * approach);
    const h = w * rex.naturalHeight / rex.naturalWidth;
    const x = left + width * (-.29 - .008 * approach);
    const y = top + height * (.255 - .03 * approach);
    frame.globalAlpha = .66 + .34 * approach;
    frame.filter = 'brightness(' + (.57 + approach * .26) + ') saturate(.56) blur(.4px)';
    frame.drawImage(rex, x, y, w, h);
  } else {
    frame.globalAlpha = 1;
    frame.filter = 'brightness(1.89) saturate(.7)';
    frame.drawImage(occupied, ...bounds);
  }
  frame.restore();
}

export function cameraSweep(camera, time, fixed = false) {
  if (fixed || camera.audioOnly) return { trim: 0, position: .5 };
  const index = Number(camera.number);
  const angle = (time + index * 1.7) * 2 * Math.PI / (13 + index % 4);
  const position = .5 + .5 * Math.max(-1, Math.min(1, 1.09 * Math.sin(angle)));
  return { trim: camera.id === 'pen' ? .065 : camera.id === 'rex' ? .11 : .18, position };
}

export function nightCamera(canvas) {
  const context = canvas.getContext('2d');
  const plate = document.createElement('canvas');
  const width = canvas.width, height = canvas.height;
  plate.width = width;
  plate.height = height;
  const frame = plate.getContext('2d');
  const body = document.createElement('canvas');
  body.width = width;
  body.height = height;
  const tint = body.getContext('2d');
  const patterns = Array.from({ length: 8 }, () => {
    const grain = document.createElement('canvas');
    grain.width = width / 2;
    grain.height = height / 2;
    const pen = grain.getContext('2d');
    const pixels = pen.createImageData(grain.width, grain.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = Math.floor(Math.random() * 256);
      pixels.data.set([value * .88, value, value * .93, 220], i);
    }
    pen.putImageData(pixels, 0, 0);
    return grain;
  });
  let last = -1;

  function draw(state, camera, now, reduced) {
    if (now - last < (reduced ? .1 : .046)) return;
    last = now;
    const fault = state.phase === 'grid';
    const disrupted = camera.audioOnly || fault || state.dropout;
    const breakUp = state.interference || disrupted;
    const trackingSlip = !camera.audioOnly && state.time >= 13.4 && state.time % 13.4 < .34;
    const unstable = !reduced && (state.interference || fault || trackingSlip);
    const frequency = state.dropout || state.trackingJump ? 5 : 3;
    const chargeView = state.chargeProgress !== null && (camera.id === 'tour' || camera.id === 'west');
    const background = image(nightArt(camera.art)).picture;
    frame.fillStyle = '#06100c';
    frame.fillRect(0, 0, width, height);
    if (!disrupted && background.naturalWidth) {
      const scale = Math.max(width / background.naturalWidth, height / background.naturalHeight);
      const w = background.naturalWidth * scale, h = background.naturalHeight * scale;
      const bounds = [(width - w) / 2, (height - h) * (camera.id === 'rex' ? .08 : .55), w, h];
      const transfer = camera.id === 'pen';
      const backgroundGrade = transfer ? 'brightness(.87) saturate(.68)'
        : state.phase === 'normal' ? 'brightness(.87) saturate(.69)' : 'brightness(.67) saturate(.55)';
      frame.save();
      frame.filter = backgroundGrade;
      frame.drawImage(background, ...bounds);
      const resident = state.animals.rex;
      const occupied = camera.id === 'rex' && resident.node === 'rex' ? image(nightArt('camera-rex-occupied')).picture : null;
      if (occupied?.naturalWidth) drawIsolationRex(frame, resident, occupied, bounds);
      frame.filter = 'none';
      const site = cameraPlanes[camera.id];
      if (transfer) drawTransferAnimals(frame, state.animals, bounds);
      for (const animal of transfer ? [] : Object.values(state.animals)) {
        if (animal.node !== camera.id || (animal === resident && occupied?.naturalWidth)) continue;
        const crossing = camera.id === 'tour';
        const stalker = animal.species === 'carnotaurus';
        const running = animal.species === 'rex' && chargeView;
        const runAtlas = running ? image(nightArt('rex-run-atlas')).picture : null;
        const character = runAtlas?.naturalWidth ? runAtlas : image(creatureArt(animal.species)).picture;
        if (!character.naturalWidth) continue;
        const approach = crossing ? state.chargeProgress / .52 : (state.chargeProgress - .52) / .48;
        const near = Math.max(0, Math.min(1, approach)) ** 1.26;
        const runX = crossing ? .69 - near * .38 : .54 + near * .05;
        const x = width * (running ? runX : stalker ? (animal.pose > .61 ? .42 : .59)
          : site.x + (animal.pose - .5) * site.slip);
        const floor = height * (running ? .59 + near * .46 : site.floor + (animal.pose - .5) * .13);
        const w = stalker ? width * .31 * site.scale : running ? width * (.27 + near * (crossing ? .52 : 1.10)) :
          width * animalScales[animal.species] * site.scale * (.68 + animal.pose * .54);
        const h = w * character.naturalHeight / character.naturalWidth * (character === runAtlas ? 1.5 : 1);
        frame.filter = 'blur(3px)';
        frame.fillStyle = '#0007';
        frame.beginPath();
        frame.ellipse(x + w * .07, floor - 2, w * .31, h * .055, 0, 0, Math.PI * 2);
        frame.fill();
        frame.filter = 'none';
        tint.clearRect(0, 0, width, height);
        tint.save();
        tint.translate(x, floor);
        if (!running && animal.pose > .61) tint.scale(-1, 1);
        tint.filter = running ? 'saturate(.48) brightness(1.12) contrast(1.08) blur(.47px)' : 'saturate(.36) brightness(.59) contrast(1.11) blur(.55px)';
        if (character === runAtlas) {
          const stride = reduced ? 2 : Math.floor(state.time * 14) % 12;
          const column = stride % 6, row = Math.floor(stride / 6) + (crossing ? 2 : 0);
          const tileWidth = character.naturalWidth / 6, tileHeight = character.naturalHeight / 4;
          tint.drawImage(character, column * tileWidth, row * tileHeight, tileWidth, tileHeight, -w / 2, -h, w, h);
        } else {
          tint.drawImage(character, -w / 2, -h, w, h);
        }
        tint.restore();
        tint.save();
        tint.globalCompositeOperation = 'source-atop';
        const shade = tint.createLinearGradient(x - w * .46, floor - h, x + w * .42, floor - h * .21);
        shade.addColorStop(0, running ? '#02050391' : '#020503e0');
        shade.addColorStop(.39, running ? '#03060541' : '#030605b5');
        shade.addColorStop(.72, site.temperature + (running ? '38' : '28'));
        shade.addColorStop(1, '#04090791');
        tint.fillStyle = shade;
        tint.fillRect(0, 0, width, height);
        tint.restore();
        frame.save();
        if (state.trackingJump && !reduced && animal.species !== 'rex') {
          frame.translate(Math.sin(now * 93) * 5, Math.cos(now * 47) * 2);
        }
        if (stalker) {
          frame.filter = 'brightness(.88) saturate(.46)';
          frame.drawImage(body, 0, 0);
          frame.filter = 'none';
          frame.fillStyle = '#fff2b5';
          frame.shadowColor = '#ffcb6e';
          frame.shadowBlur = 4;
          for (const [eye, elevation] of [[.371, .871], [.248, .859]]) {
            const dx = eye * w * (animal.pose > .61 ? -1 : 1);
            frame.beginPath();
            frame.arc(x - dx, floor - elevation * h, 1.75, 0, Math.PI * 2);
            frame.fill();
          }
        } else frame.drawImage(body, 0, 0);
        frame.restore();
      }
      if (camera.id === 'west' || camera.id === 'east' || camera.id === 'dilo') {
        // Retain the foliage and wall at the lens edge in front of moving animals.
        frame.save();
        frame.beginPath();
        if (camera.id === 'east') {
          frame.moveTo(width * .88, 0);
          frame.lineTo(width, 0);
          frame.lineTo(width, height);
          frame.lineTo(width * .93, height);
          frame.lineTo(width * .82, height * .47);
        } else {
          frame.moveTo(0, 0);
          frame.lineTo(width * .17, 0);
          frame.lineTo(width * .12, height * .6);
          frame.lineTo(width * .20, height);
          frame.lineTo(0, height);
        }
        frame.closePath();
        frame.clip();
        frame.filter = backgroundGrade;
        frame.drawImage(background, ...bounds);
        frame.restore();
      }
      frame.restore();
      const fog = frame.createLinearGradient(0, 0, 0, height);
      fog.addColorStop(0, transfer ? '#132d2326' : '#132d2360');
      fog.addColorStop(.65, '#132d2318');
      fog.addColorStop(1, transfer ? '#020b063e' : '#020b06a2');
      frame.fillStyle = fog;
      frame.fillRect(0, 0, width, height);
      if (camera.id !== 'lobby' && camera.id !== 'maintenance') {
        frame.strokeStyle = '#a8cebc30';
        frame.beginPath();
        for (let i = 0; i < 64; i++) {
          const x = (i * 71.95 + now * 18) % width;
          const y = (i * 17.7 + now * (129 + i % 7 * 9)) % height;
          frame.moveTo(x, y);
          frame.lineTo(x - 3, y + 6 + i % 9);
        }
        frame.stroke();
      }
    }
    if (state.block === 'obscured') {
      const splash = frame.createRadialGradient(width * .63, height * .47, 14, width * .63, height * .47, width * .52);
      splash.addColorStop(0, '#445629e8');
      splash.addColorStop(.52, '#2b381bb4');
      splash.addColorStop(1, '#131b101a');
      frame.fillStyle = splash;
      frame.fillRect(0, 0, width, height);
    }
    if (state.tapeBleed) {
      const splice = image(nightArt('recovered-transmission')).picture;
      if (splice.naturalWidth) {
        frame.save();
        frame.globalAlpha = reduced ? .48 : .75;
        frame.filter = 'grayscale(.93) contrast(1.38) brightness(.64)';
        frame.drawImage(splice, 0, 0, width, height);
        frame.restore();
      }
    }

    const roll = unstable ? (now * 109 + Math.sin(now * 8) * 23) % height : 0;
    const shaking = state.chargeProgress !== null && camera.id === 'west';
    const jiggle = reduced || !shaking ? 0 : Math.sin(now * 22) * 4;
    context.fillStyle = '#040906';
    context.fillRect(0, 0, width, height);
    // Pan the whole exposure together. Fixed overlays and tape damage sit above the lens.
    const sweep = cameraSweep(camera, state.time, reduced || chargeView || state.tapeBleed);
    const crop = width * sweep.trim;
    const left = crop * sweep.position;
    const top = height * sweep.trim * .5;
    const span = width - crop, depth = height - 2 * top;
    const expose = y => context.drawImage(plate, left, top, span, depth, jiggle, y, width, height);
    expose(roll);
    if (roll) expose(roll - height);
    const grain = patterns[Math.floor(now * (reduced ? 7 : 27)) % patterns.length];
    context.save();
    context.imageSmoothingEnabled = false;
    const clearFeed = camera.id === 'pen' || camera.id === 'rex' || chargeView;
    context.globalAlpha = reduced ? (breakUp ? .17 : .05) : (unstable ? .46 : camera.audioOnly ? .10 : clearFeed ? .07 : .12);
    context.drawImage(grain, 0, 0, width, height);
    context.restore();

    if (!reduced) {
      const tracking = (now * (breakUp ? 265 : 53)) % height;
      const bandCount = unstable ? 13 : camera.audioOnly ? 1 : 3;
      for (let i = 0; i < bandCount; i++) {
        const y = Math.floor((tracking + i * 32.31) % height);
        const h = Math.min(3 + i % 3 * (unstable ? 9 : 3), height - y);
        const shift = Math.sin(now * 21 + i * frequency) * (unstable ? 44 : 11);
        const sample = Math.min(height - h, (y + height - roll) % height);
        context.globalAlpha = breakUp ? .77 : .7;
        context.drawImage(plate, left, top + sample * depth / height, span, h * depth / height, shift, y, width, h);
        context.fillStyle = i % 2 ? '#8aced33f' : '#a9d6c474';
        context.fillRect(Math.max(0, shift), y, width, 1);
        context.fillStyle = '#9c373659';
        context.fillRect(0, y + 2, width, 1);
      }
      context.globalAlpha = 1;
      const bar = context.createLinearGradient(0, tracking - 16, 0, tracking + 16);
      bar.addColorStop(0, '#b8e7c200');
      bar.addColorStop(.5, unstable ? '#c3ecce4a' : '#a6d3b228');
      bar.addColorStop(1, '#b8e7c200');
      context.fillStyle = bar;
      context.fillRect(0, tracking - 16, width, 32);
    }
  }

  return { draw };
}
