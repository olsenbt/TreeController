const CACHE = 'tree-controller-v57';
const MARVEL_CATALOG = './assets/marvel/registry.json';
const MARVEL_RECORDINGS = './assets/marvel/recordings.json';
const OMNITRIX_MEDIA = [
  'heatblast', 'wildmutt', 'diamondhead', 'xlr8', 'grey_matter',
  'four_arms', 'stinkfly', 'ripjaws', 'upgrade', 'ghostfreak',
].flatMap(alien => ['-silhouette.webp', '.webp', '-show.mp3'].map(suffix => './assets/omnitrix/' + alien + suffix));
const GATHERING_MEDIA = [
  ...['blue', 'green', 'red', 'purple', 'yellow', 'white', 'cyan', 'orange', 'magenta'].map(id => `./assets/gathering/kyber/${id}.webp`),
  ...['ignite', 'idle', 'retract', 'swing', 'swing-alt', 'block', 'clash', 'force', 'lightning', 'droid'].map(id => `./assets/gathering/audio/${id}.mp3`),
];
const APP_SHELL = [
  './js/smash.js', './js/smash-fighters.js', './css/smash.css', './assets/smash/emblem.svg', './assets/smash/select.webp',
  './js/performances.js', './js/show-player.js', './css/shows.css',
  './js/countdown-show.js', './js/countdown.js', './css/countdown.css',
  './js/live-frames.js', './js/omni-catalog.js', './js/ultimatrix.js', './js/ultimate-audio.js', './css/ultimatrix.css',
  './assets/ultimatrix/emblem.svg', './assets/ultimatrix/tick.mp3', './assets/ultimatrix/burst.mp3', './assets/ultimatrix/pulse.mp3', './assets/ultimatrix/rath.mp3',
  './js/effect-studio.js', './js/studio-patterns.js', './css/effect-studio.css',
  './', './index.html', './manifest.json', './css/styles.css', './css/omnitrix.css', './css/marvel.css', './js/index.js',
  './js/iro.js', './js/effects.js', './js/tree-preview.js', './js/paint.js', './js/storage.js',
  './js/advent.js', './js/spatial-previews.js', './js/omnitrix.js', './js/omnitrix-aliens.js', './js/pokemon-draw.js', './js/pokemon-cry.js', './adventContents.json',
  './pokemonColors.json', './assets/icon.png', './assets/icon-512.png', './assets/led-preview.json',
  './assets/lilita-one.ttf', './assets/silkscreen.ttf', ...OMNITRIX_MEDIA,
  './js/marvel.js', './js/marvel-data.js', './js/marvel-audio.js', './js/marvel-views.js', './js/marvel-telemetry.js',
  './js/advent-picker.js', './css/advent-picker.css',
  './js/gathering.js', './js/gathering-preview.js', './js/gathering-motion.js', './js/gathering-audio.js', './css/gathering.css',
  './js/gathering-controls.js', './js/gathering-design.js', './assets/gathering/workshop.webp',
  './js/gathering-model.js', './assets/gathering/jedi.svg', './assets/gathering/bungee.ttf', ...GATHERING_MEDIA,
  './js/jurassic.js', './js/jurassic-world.js', './js/jurassic-visuals.js', './js/jurassic-audio.js', './css/jurassic.css',
  './js/jurassic-game.js', './js/jurassic-shifts.js', './js/jurassic-night-visuals.js', './js/jurassic-camera.js', './css/jurassic-game.css', './assets/jurassic/paleo-credits.json',
  './js/jurassic-orientation.js',
  './assets/jurassic/park.json', './assets/jurassic/emblem.svg', './assets/jurassic/wordmark.svg',
  './assets/isaac/gift.json', './assets/isaac/isaac-face.webp',
  MARVEL_CATALOG, MARVEL_RECORDINGS, './assets/marvel/telemetry-layout.json',
  './assets/marvel/plex-sans.woff2', './assets/marvel/plex-mono.woff2',
  './assets/marvel/shield.webp', './assets/marvel/assemble.webp', './assets/marvel/avengers-emblem.svg', './assets/marvel/snap.mp3',
];
const shellUrls = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).href));
const marvelMedia = new URL('./assets/marvel/', self.registration.scope).href;
const atlas = new URL('./assets/ultimatrix/atlas/', self.registration.scope).href;
const smashMedia = new URL('./assets/smash/', self.registration.scope).href;
const jurassicMedia = new URL('./assets/jurassic/', self.registration.scope).href;
const onDemandMedia = [jurassicMedia, atlas, smashMedia];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(APP_SHELL);
    const [catalog, recordings] = await Promise.all([cache.match(MARVEL_CATALOG), cache.match(MARVEL_RECORDINGS)]);
    const { subjects } = await catalog.json();
    const ids = Object.keys(await recordings.json());
    await cache.addAll([
      ...subjects.flatMap(([id]) => [marvelMedia + id + '.webp', marvelMedia + id + '-tile.webp',
        marvelMedia + 'marvel_' + id.replace(/-/g, '_') + '.telemetry']),
      ...ids.map(id => marvelMedia + 'recordings/' + id + '.mp3'),
    ]);
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith('tree-controller-') && name !== CACHE)
    .map(name => caches.delete(name)))));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const onDemand = onDemandMedia.some(prefix => request.url.startsWith(prefix));
  if (!shellUrls.has(request.url) && !request.url.startsWith(marvelMedia) && !onDemand) return;
  if (onDemand && !shellUrls.has(request.url) && !request.headers.has('Range')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const existing = await cache.match(request);
      if (existing) return existing;
      const fresh = await fetch(request);
      if (fresh.ok && fresh.status === 200) await cache.put(request, fresh.clone()).catch(() => {});
      return fresh;
    })());
    return;
  }
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request)) || Response.error();
  }));
});
