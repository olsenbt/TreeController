const CACHE = 'tree-controller-v16';
const OMNITRIX_MEDIA = [
  'heatblast', 'wildmutt', 'diamondhead', 'xlr8', 'grey_matter',
  'four_arms', 'stinkfly', 'ripjaws', 'upgrade', 'ghostfreak',
].flatMap(alien => ['-silhouette.webp', '.webp', '-show.mp3'].map(suffix => './assets/omnitrix/' + alien + suffix));
const APP_SHELL = [
  './', './index.html', './manifest.json', './css/styles.css', './css/omnitrix.css', './js/index.js',
  './js/iro.js', './js/effects.js', './js/tree-preview.js', './js/paint.js', './js/storage.js',
  './js/advent.js', './js/spatial-previews.js', './js/omnitrix.js', './js/omnitrix-aliens.js', './js/pokemon-draw.js', './js/pokemon-cry.js', './adventContents.json',
  './pokemonColors.json', './assets/icon.png', './assets/icon-512.png', './assets/led-preview.json',
  './assets/lilita-one.ttf', './assets/silkscreen.ttf', ...OMNITRIX_MEDIA
];
const shellUrls = new Set(APP_SHELL.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(APP_SHELL)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith('tree-controller-') && name !== CACHE)
    .map(name => caches.delete(name)))));
});
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !shellUrls.has(request.url)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(request)) || Response.error();
  }));
});
