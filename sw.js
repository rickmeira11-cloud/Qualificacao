// Service worker: cache do app shell para abrir sem sinal. Dados do Supabase nunca são cacheados.
var CACHE = 'leads-shell-v1';
var SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'manifest.webmanifest', 'logo-systextil.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(SHELL); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var mesmo = url.origin === self.location.origin;
  if (!mesmo && url.hostname !== 'cdn.jsdelivr.net') return;
  e.respondWith(
    fetch(req).then(function(res){
      if (res && res.ok) { var cp = res.clone(); caches.open(CACHE).then(function(c){ c.put(req, cp); }); }
      return res;
    }).catch(function(){
      return caches.match(req).then(function(r){ return r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()); });
    })
  );
});
