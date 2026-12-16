const CACHE = 'julia-v83-uploads';
const ASSETS = [
  './', './index.html', './data.js?v=65', './sync-config.js?v=65',
  './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png',
  './audio/julia-goed-antwoord.m4a', './audio/sara-goed-antwoord.m4a',
  './audio/julia-klok.wav', './audio/klok-tik.wav'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('julia-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

async function cachedAudioRange(request, range) {
  const cached = await caches.match(request.url);
  if (!cached) return Response.error();
  const audio = await cached.blob();
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range);
  const size = audio.size;
  if (!match || (!match[1] && !match[2])) {
    return new Response(null, {status:416, headers:{'Content-Range':`bytes */${size}`}});
  }
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || end < start) {
    return new Response(null, {status:416, headers:{'Content-Range':`bytes */${size}`}});
  }
  return new Response(audio.slice(start, end + 1), {status:206, headers:{
    'Accept-Ranges':'bytes',
    'Content-Range':`bytes ${start}-${end}/${size}`,
    'Content-Length':String(end - start + 1),
    'Content-Type':audio.type || 'application/octet-stream'
  }});
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  const range = request.headers.get('Range');
  if (range) {
    event.respondWith(fetch(request).catch(() => cachedAudioRange(request, range)));
    return;
  }
  event.respondWith(fetch(request, {cache:'no-store'}).then(response => {
    if (response.status === 200) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {}));
    }
    return response;
  }).catch(async () => (await caches.match(request)) ||
    (request.mode === 'navigate' && await caches.match('./index.html')) || Response.error()));
});
