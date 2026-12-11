import { parkMedia } from './jurassic-world.js';
import { cameras } from './jurassic-shifts.js';

export const nightArt = key => parkMedia('night', key, 'webp');
export const creatureArt = key => key === 'carnotaurus' ? parkMedia('specimens', key, 'webp') : nightArt(key);
export const thresholdArt = key => nightArt('hall-' + key);
export const strikeArt = key => nightArt('strike-' + key);
export const dossierArt = key => nightArt('archive-' + key);

const species = ['raptor', 'dilophosaurus', 'rex', 'carnotaurus'];
const occupiedFeeds = { pen: 'raptor', rex: 'rex' };
const occupiedArt = id => nightArt(id === 'pen' ? 'camera-pen-transfer' : 'camera-rex-occupied');
const imageCache = new Map();
// Ground positions and sight lines for each fixed camera, in frame coordinates.
const cameraPlanes = {
  pen: { x: .50, floor: .70, scale: .68, slip: .47, temperature: '#698e72' },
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
    ...Object.keys(occupiedFeeds).map(occupiedArt),
  ].map(url => image(url).ready));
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
    const disrupted = camera.audioOnly || fault;
    const breakUp = state.interference || disrupted;
    const unstable = !reduced && (state.interference || fault || (!camera.audioOnly && now % 13.4 < .34));
    const frequency = state.encounter?.stage === 'approach' ? 5 : 3;
    const background = image(nightArt(camera.art)).picture;
    frame.fillStyle = '#06100c';
    frame.fillRect(0, 0, width, height);
    if (!disrupted && background.naturalWidth) {
      const scale = Math.max(width / background.naturalWidth, height / background.naturalHeight);
      const w = background.naturalWidth * scale, h = background.naturalHeight * scale;
      const bounds = [(width - w) / 2, (height - h) * .55, w, h];
      const backgroundGrade = camera.id === 'pen' ? 'brightness(1.01) saturate(.67)'
        : state.phase === 'normal' ? 'brightness(.87) saturate(.69)' : 'brightness(.67) saturate(.55)';
      frame.save();
      frame.filter = backgroundGrade;
      frame.drawImage(background, ...bounds);
      const resident = state.animals[occupiedFeeds[camera.id]];
      const occupied = resident?.node === camera.id ? image(occupiedArt(camera.id)).picture : null;
      if (occupied?.naturalWidth) {
        frame.save();
        if (camera.id === 'rex') {
          // The door stays fixed as the head comes forward inside the dark shed.
          frame.beginPath();
          frame.rect(bounds[0] + w * .124, bounds[1] + h * .04, w * .285, h * .54);
          frame.clip();
          frame.globalAlpha = resident.pose >= .90 ? .95 : resident.pose >= .78 ? .70 : resident.pose >= .6 ? .43 : .16;
        }
        frame.drawImage(occupied, ...bounds);
        frame.restore();
      }
      frame.filter = 'none';
      const site = cameraPlanes[camera.id];
      for (const animal of Object.values(state.animals)) {
        if (animal.node !== camera.id || (animal === resident && occupied?.naturalWidth)) continue;
        const crossing = camera.id === 'tour';
        const running = animal.species === 'rex' && state.chargeProgress !== null && (crossing || camera.id === 'west');
        const runAtlas = running ? image(nightArt('rex-run-atlas')).picture : null;
        const character = runAtlas?.naturalWidth ? runAtlas : image(creatureArt(animal.species)).picture;
        if (!character.naturalWidth) continue;
        const approach = crossing ? state.chargeProgress / .52 : (state.chargeProgress - .52) / .48;
        const near = Math.max(0, Math.min(1, approach)) ** 1.26;
        const runX = crossing ? .69 - near * .38 : .54 + near * .05;
        const x = width * (running ? runX : site.x + (animal.pose - .5) * site.slip);
        const floor = height * (running ? .59 + near * .46 : site.floor + (animal.pose - .5) * .13);
        const w = running ? width * (.22 + near * (crossing ? .54 : 1.13)) :
          width * animalScales[animal.species] * site.scale * (.68 + animal.pose * .54);
        const h = w * character.naturalHeight / character.naturalWidth * (character === runAtlas ? 1.5 : 1);
        if (camera.id !== 'pen') {
          frame.filter = 'blur(3px)';
          frame.fillStyle = '#0007';
          frame.beginPath();
          frame.ellipse(x + w * .07, floor - 2, w * .31, h * .055, 0, 0, Math.PI * 2);
          frame.fill();
          frame.filter = 'none';
        }
        tint.clearRect(0, 0, width, height);
        tint.save();
        tint.translate(x, floor);
        if (!running && animal.pose > .61) tint.scale(-1, 1);
        tint.filter = running ? 'saturate(.41) brightness(.77) contrast(1.08) blur(.47px)' : 'saturate(.36) brightness(.59) contrast(1.11) blur(.55px)';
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
        shade.addColorStop(0, '#020503e0');
        shade.addColorStop(.39, running ? '#03060561' : '#030605b5');
        shade.addColorStop(.72, site.temperature + (running ? '38' : '28'));
        shade.addColorStop(1, '#04090791');
        tint.fillStyle = shade;
        tint.fillRect(0, 0, width, height);
        tint.restore();
        if (camera.id === 'pen') {
          frame.save();
          frame.beginPath();
          // Only the gaps between the foreground bars can reveal animals in the transfer pen.
          for (let bar = 0; bar < 9; bar++) {
            const gateX = bounds[0] + bounds[2] * (.339 + bar * .034);
            for (const [top, opening] of [[.285, .103], [.407, .136]]) {
              frame.rect(gateX, bounds[1] + bounds[3] * top, bounds[2] * .026, bounds[3] * opening);
            }
          }
          frame.clip();
          frame.drawImage(body, 0, 0);
          frame.restore();
        } else frame.drawImage(body, 0, 0);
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
      fog.addColorStop(0, camera.id === 'pen' ? '#132d2326' : '#132d2360');
      fog.addColorStop(.65, '#132d2318');
      fog.addColorStop(1, '#020b06a2');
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
    const shaking = state.encounter?.stage === 'approach' || state.chargeProgress !== null && camera.id === 'west';
    const jiggle = reduced || !shaking ? 0 : Math.sin(now * 22) * 4;
    context.fillStyle = '#040906';
    context.fillRect(0, 0, width, height);
    context.drawImage(plate, jiggle, roll);
    if (roll) context.drawImage(plate, -jiggle, roll - height);
    const grain = patterns[Math.floor(now * (reduced ? 7 : 27)) % patterns.length];
    context.save();
    context.imageSmoothingEnabled = false;
    context.globalAlpha = reduced ? (breakUp ? .17 : .05) : (unstable ? .46 : camera.audioOnly ? .10 : .12);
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
        context.drawImage(plate, 0, sample, width, h, shift, y, width, h);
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
